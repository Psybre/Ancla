//! OZ multisig smart account + account-level code pins (Ancla day-1 probe).
//! Account-level pins apply to EVERY context that calls a pinned contract,
//! whatever rule the signer selects, which closes the alternate-rule bypass.
#![no_std]
use soroban_sdk::{
    auth::{Context, ContractContext, CustomAccountInterface},
    contract, contractclient, contracterror, contractimpl, contracttype, crypto::Hash,
    panic_with_error, Address, BytesN, Env, Executable, Map, String, Symbol, Val, Vec,
};
use stellar_accounts::smart_account::{
    self, AuthDigestPreimage, AuthPayload, ContextRule, ContextRuleType, ExecutionEntryPoint, Signer, SmartAccount, SmartAccountError,
};

#[contractclient(name = "RegistryClient")]
pub trait RegistryIface { fn is_revoked(e: Env, wasm_hash: BytesN<32>) -> bool; }

#[contracttype]
enum Key { Pins, Registry }

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum PinError { AcctCodeChanged = 101, AcctRevoked = 102, AcctNotWasm = 103 }

#[contract]
pub struct PinnedAccount;

#[contractimpl]
impl PinnedAccount {
    pub fn __constructor(e: &Env, name: String, signers: Vec<Signer>, policies: Map<Address, Val>, registry: Address) {
        smart_account::add_context_rule(e, &ContextRuleType::Default, &name, None, &signers, &policies);
        e.storage().instance().set(&Key::Registry, &registry);
        e.storage().instance().set(&Key::Pins, &Map::<Address, BytesN<32>>::new(e));
    }
    /// Admin-only (self auth): pin `target` at account level.
    pub fn set_account_pin(e: &Env, target: Address, wasm_hash: BytesN<32>) {
        e.current_contract_address().require_auth();
        let mut pins: Map<Address, BytesN<32>> = e.storage().instance().get(&Key::Pins).unwrap();
        pins.set(target, wasm_hash);
        e.storage().instance().set(&Key::Pins, &pins);
    }
    pub fn account_pins(e: &Env) -> Map<Address, BytesN<32>> {
        e.storage().instance().get(&Key::Pins).unwrap()
    }
}

#[contractimpl]
impl CustomAccountInterface for PinnedAccount {
    type Error = SmartAccountError;
    type Signature = AuthPayload;

    fn __check_auth(e: Env, signature_payload: Hash<32>, signatures: AuthPayload, auth_contexts: Vec<Context>) -> Result<(), Self::Error> {
        let pins: Map<Address, BytesN<32>> = e.storage().instance().get(&Key::Pins).unwrap();
        if !pins.is_empty() {
            let registry: Address = e.storage().instance().get(&Key::Registry).unwrap();
            for ctx in auth_contexts.iter() {
                if let Context::Contract(ContractContext { contract, .. }) = ctx {
                    if let Some(pinned) = pins.get(contract.clone()) {
                        let h = match contract.executable() {
                            Some(Executable::Wasm(h)) => h,
                            _ => panic_with_error!(&e, PinError::AcctNotWasm),
                        };
                        if h != pinned { panic_with_error!(&e, PinError::AcctCodeChanged) }
                        if RegistryClient::new(&e, &registry).is_revoked(&h) { panic_with_error!(&e, PinError::AcctRevoked) }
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
