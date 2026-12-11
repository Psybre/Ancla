//! OZ multisig smart account + account-level code GUARD + RECEIVER-CODE PIN (Ancla TW probe):
//! any call to a guarded function (e.g. fund_escrow) on ANY contract requires that the
//! contract's resolved Wasm hash is in an allowlist (e.g. official Trustless Work escrow
//! hashes) and not revoked, regardless of which context rule the signer selects.
//! Account-level pins apply to EVERY context that calls a pinned contract,
//! whatever rule the signer selects, which closes the alternate-rule bypass.
#![no_std]
use soroban_sdk::{
    auth::{Context, ContractContext, CustomAccountInterface},
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    crypto::Hash,
    panic_with_error, Address, BytesN, Env, Executable, IntoVal, Map, String, Symbol, Val, Vec,
};
use stellar_accounts::smart_account::{
    self, AuthDigestPreimage, AuthPayload, ContextRule, ContextRuleType, ExecutionEntryPoint,
    Signer, SmartAccount, SmartAccountError,
};

#[contractclient(name = "RegistryClient")]
pub trait RegistryIface {
    fn is_revoked(e: Env, wasm_hash: BytesN<32>) -> bool;
    fn is_revoked_by(e: Env, publisher: Address, wasm_hash: BytesN<32>) -> bool;
}

/// Globally revoked/suspended, OR revoked for themselves by the publisher this pin trusts (T-11).
fn revoked(e: &Env, registry: &Address, hash: &BytesN<32>, publisher: Option<Address>) -> bool {
    let reg = RegistryClient::new(e, registry);
    reg.is_revoked(hash) || publisher.is_some_and(|p| reg.is_revoked_by(&p, hash))
}

#[contracttype]
enum Key {
    Pins,
    Registry,
    GuardFns,
    GuardAllowed,
    RcvPins,
    /// target -> trusted publisher for account pins.
    AcctPublishers,
    /// escrow -> trusted publisher for the receiver pin.
    RcvPublishers,
    /// trusted publisher for the guard's allowed hashes.
    GuardPublisher,
}

#[contracttype]
#[derive(Clone)]
pub struct RcvPin {
    pub receiver: Address,
    pub hash: BytesN<32>,
}

/// Emitted when an account-level pin is set or replaced.
#[contractevent(topics = ["pinned"])]
pub struct Pinned {
    #[topic]
    pub target: Address,
    pub wasm_hash: BytesN<32>,
}

/// Emitted when a Trustless Work escrow's receiver code is pinned.
#[contractevent(topics = ["receiver_pinned"])]
pub struct ReceiverPinned {
    #[topic]
    pub escrow: Address,
    pub receiver: Address,
    pub wasm_hash: BytesN<32>,
}

/// Emitted when the guard (function names + allowed hashes) is replaced.
#[contractevent(topics = ["guard_set"])]
pub struct GuardSet {
    pub fns: Vec<Symbol>,
    pub allowed: Vec<BytesN<32>>,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum PinError {
    AcctCodeChanged = 101,
    AcctRevoked = 102,
    AcctNotWasm = 103,
    GuardNotWasm = 104,
    GuardNotAllowed = 105,
    GuardRevoked = 106,
    RcvNoPin = 107,
    RcvNotWasm = 108,
    RcvCodeChanged = 109,
    RcvRevoked = 110,
    RcvNotContract = 111,
    RcvHashMismatch = 112,
}

#[contract]
pub struct PinnedAccount;

#[contractimpl]
impl PinnedAccount {
    pub fn __constructor(
        e: &Env,
        name: String,
        signers: Vec<Signer>,
        policies: Map<Address, Val>,
        registry: Address,
    ) {
        smart_account::add_context_rule(
            e,
            &ContextRuleType::Default,
            &name,
            None,
            &signers,
            &policies,
        );
        e.storage().instance().set(&Key::Registry, &registry);
        e.storage()
            .instance()
            .set(&Key::Pins, &Map::<Address, BytesN<32>>::new(e));
    }
    /// Admin-only (self auth): pin `target` at account level.
    pub fn set_account_pin(e: &Env, target: Address, wasm_hash: BytesN<32>) {
        e.current_contract_address().require_auth();
        let mut pins: Map<Address, BytesN<32>> = e.storage().instance().get(&Key::Pins).unwrap();
        pins.set(target.clone(), wasm_hash.clone());
        e.storage().instance().set(&Key::Pins, &pins);
        Pinned { target, wasm_hash }.publish(e);
    }
    /// View: the Wasm hash `target` resolves to TODAY (follows CAP-85 external references),
    /// or `None` if it is not a Wasm contract. This is the value the pin checks compare against.
    pub fn resolved_hash(_e: &Env, target: Address) -> Option<BytesN<32>> {
        match target.executable() {
            Some(Executable::Wasm(h)) => Some(h),
            _ => None,
        }
    }
    /// Self-auth: guarded function names + allowed Wasm hashes (replaces previous guard).
    pub fn set_guard(e: &Env, fns: Vec<Symbol>, allowed: Vec<BytesN<32>>) {
        e.current_contract_address().require_auth();
        e.storage().instance().set(&Key::GuardFns, &fns);
        e.storage().instance().set(&Key::GuardAllowed, &allowed);
        GuardSet { fns, allowed }.publish(e);
    }
    pub fn guard(e: &Env) -> (Vec<Symbol>, Vec<BytesN<32>>) {
        (
            e.storage()
                .instance()
                .get(&Key::GuardFns)
                .unwrap_or(Vec::new(e)),
            e.storage()
                .instance()
                .get(&Key::GuardAllowed)
                .unwrap_or(Vec::new(e)),
        )
    }
    /// Self-auth. Pin an escrow's RECEIVER code. The receiver is read from the escrow's own state
    /// (`get_escrow().roles.receiver`) now, outside any auth callback (a callback into the escrow from
    /// `__check_auth` would be a re-entrant call and is forbidden). `expected_hash` must equal the
    /// receiver's currently resolved Wasm hash (explicit consent, no race). Call after funding: TW locks
    /// roles once the escrow holds funds, so the receiver can no longer change.
    pub fn pin_receiver(e: &Env, escrow: Address, expected_hash: BytesN<32>) {
        e.current_contract_address().require_auth();
        let es: Map<Symbol, Val> =
            e.invoke_contract(&escrow, &Symbol::new(e, "get_escrow"), Vec::new(e));
        let roles: Map<Symbol, Val> = es.get(Symbol::new(e, "roles")).unwrap().into_val(e);
        let receiver: Address = roles.get(Symbol::new(e, "receiver")).unwrap().into_val(e);
        let h = match receiver.executable() {
            Some(Executable::Wasm(h)) => h,
            _ => panic_with_error!(e, PinError::RcvNotContract),
        };
        if h != expected_hash {
            panic_with_error!(e, PinError::RcvHashMismatch)
        }
        let mut m: Map<Address, RcvPin> = e
            .storage()
            .instance()
            .get(&Key::RcvPins)
            .unwrap_or(Map::new(e));
        m.set(
            escrow.clone(),
            RcvPin {
                receiver: receiver.clone(),
                hash: h.clone(),
            },
        );
        e.storage().instance().set(&Key::RcvPins, &m);
        ReceiverPinned {
            escrow,
            receiver,
            wasm_hash: h,
        }
        .publish(e);
    }
    pub fn receiver_pins(e: &Env) -> Map<Address, RcvPin> {
        e.storage()
            .instance()
            .get(&Key::RcvPins)
            .unwrap_or(Map::new(e))
    }
    /// Self-auth (T-11). Also refuse `target` when `publisher` revoked its pinned hash for itself.
    /// Reuses the existing AcctRevoked (102) error.
    pub fn set_pin_publisher(e: &Env, target: Address, publisher: Address) {
        e.current_contract_address().require_auth();
        let mut m: Map<Address, Address> = e
            .storage()
            .instance()
            .get(&Key::AcctPublishers)
            .unwrap_or(Map::new(e));
        m.set(target, publisher);
        e.storage().instance().set(&Key::AcctPublishers, &m);
    }
    /// Self-auth (T-11). Same for an escrow's receiver pin (reuses RcvRevoked, 110).
    pub fn set_receiver_publisher(e: &Env, escrow: Address, publisher: Address) {
        e.current_contract_address().require_auth();
        let mut m: Map<Address, Address> = e
            .storage()
            .instance()
            .get(&Key::RcvPublishers)
            .unwrap_or(Map::new(e));
        m.set(escrow, publisher);
        e.storage().instance().set(&Key::RcvPublishers, &m);
    }
    /// Self-auth (T-11). Same for the guard's allowed hashes (reuses GuardRevoked, 106).
    pub fn set_guard_publisher(e: &Env, publisher: Address) {
        e.current_contract_address().require_auth();
        e.storage().instance().set(&Key::GuardPublisher, &publisher);
    }
    /// Self-auth. Removes every trusted publisher (account pins, receiver pins and guard).
    pub fn clear_publishers(e: &Env) {
        e.current_contract_address().require_auth();
        e.storage().instance().remove(&Key::AcctPublishers);
        e.storage().instance().remove(&Key::RcvPublishers);
        e.storage().instance().remove(&Key::GuardPublisher);
    }
    /// View: (account-pin publishers, receiver-pin publishers, guard publisher).
    pub fn publishers(
        e: &Env,
    ) -> (
        Map<Address, Address>,
        Map<Address, Address>,
        Option<Address>,
    ) {
        (
            e.storage()
                .instance()
                .get(&Key::AcctPublishers)
                .unwrap_or(Map::new(e)),
            e.storage()
                .instance()
                .get(&Key::RcvPublishers)
                .unwrap_or(Map::new(e)),
            e.storage().instance().get(&Key::GuardPublisher),
        )
    }
    pub fn account_pins(e: &Env) -> Map<Address, BytesN<32>> {
        e.storage().instance().get(&Key::Pins).unwrap()
    }
}

#[contractimpl]
impl CustomAccountInterface for PinnedAccount {
    type Error = SmartAccountError;
    type Signature = AuthPayload;

    fn __check_auth(
        e: Env,
        signature_payload: Hash<32>,
        signatures: AuthPayload,
        auth_contexts: Vec<Context>,
    ) -> Result<(), Self::Error> {
        let gfns: Vec<Symbol> = e
            .storage()
            .instance()
            .get(&Key::GuardFns)
            .unwrap_or(Vec::new(&e));
        if !gfns.is_empty() {
            let allowed: Vec<BytesN<32>> = e
                .storage()
                .instance()
                .get(&Key::GuardAllowed)
                .unwrap_or(Vec::new(&e));
            let registry: Address = e.storage().instance().get(&Key::Registry).unwrap();
            let gpub: Option<Address> = e.storage().instance().get(&Key::GuardPublisher);
            for ctx in auth_contexts.iter() {
                if let Context::Contract(ContractContext {
                    contract, fn_name, ..
                }) = ctx
                {
                    if gfns.contains(&fn_name) {
                        let h = match contract.executable() {
                            Some(Executable::Wasm(h)) => h,
                            _ => panic_with_error!(&e, PinError::GuardNotWasm),
                        };
                        if !allowed.contains(&h) {
                            panic_with_error!(&e, PinError::GuardNotAllowed)
                        }
                        if revoked(&e, &registry, &h, gpub.clone()) {
                            panic_with_error!(&e, PinError::GuardRevoked)
                        }
                    }
                }
            }
        }
        // Receiver-code pins: releasing an escrow requires its pinned receiver to still run the pinned code.
        let rel_a = Symbol::new(&e, "release_funds");
        let rel_b = Symbol::new(&e, "approve_and_release_milestones");
        let rcv: Map<Address, RcvPin> = e
            .storage()
            .instance()
            .get(&Key::RcvPins)
            .unwrap_or(Map::new(&e));
        let rcv_pubs: Map<Address, Address> = e
            .storage()
            .instance()
            .get(&Key::RcvPublishers)
            .unwrap_or(Map::new(&e));
        for ctx in auth_contexts.iter() {
            if let Context::Contract(ContractContext {
                contract, fn_name, ..
            }) = ctx
            {
                if fn_name == rel_a || fn_name == rel_b {
                    let pin = match rcv.get(contract.clone()) {
                        Some(p) => p,
                        None => panic_with_error!(&e, PinError::RcvNoPin),
                    };
                    let h = match pin.receiver.executable() {
                        Some(Executable::Wasm(h)) => h,
                        _ => panic_with_error!(&e, PinError::RcvNotWasm),
                    };
                    if h != pin.hash {
                        panic_with_error!(&e, PinError::RcvCodeChanged)
                    }
                    let registry: Address = e.storage().instance().get(&Key::Registry).unwrap();
                    let rpub = rcv_pubs.get(contract.clone());
                    if revoked(&e, &registry, &h, rpub) {
                        panic_with_error!(&e, PinError::RcvRevoked)
                    }
                }
            }
        }
        let pins: Map<Address, BytesN<32>> = e.storage().instance().get(&Key::Pins).unwrap();
        if !pins.is_empty() {
            let registry: Address = e.storage().instance().get(&Key::Registry).unwrap();
            let acct_pubs: Map<Address, Address> = e
                .storage()
                .instance()
                .get(&Key::AcctPublishers)
                .unwrap_or(Map::new(&e));
            for ctx in auth_contexts.iter() {
                if let Context::Contract(ContractContext { contract, .. }) = ctx {
                    if let Some(pinned) = pins.get(contract.clone()) {
                        let h = match contract.executable() {
                            Some(Executable::Wasm(h)) => h,
                            _ => panic_with_error!(&e, PinError::AcctNotWasm),
                        };
                        if h != pinned {
                            panic_with_error!(&e, PinError::AcctCodeChanged)
                        }
                        if revoked(&e, &registry, &h, acct_pubs.get(contract.clone())) {
                            panic_with_error!(&e, PinError::AcctRevoked)
                        }
                    }
                }
            }
        }
        smart_account::do_check_auth(&e, &signature_payload, &signatures, &auth_contexts)
    }
}

#[contractimpl(contracttrait)]
impl SmartAccount for PinnedAccount {}

#[contractimpl(contracttrait)]
impl ExecutionEntryPoint for PinnedAccount {}

#[cfg(test)]
mod test;
#[cfg(test)]
mod test_bypass;
#[cfg(test)]
mod test_expiry;
#[cfg(test)]
mod test_followup;
#[cfg(test)]
mod test_mainspring;
#[cfg(test)]
mod test_passkey;
