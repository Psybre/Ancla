//! `code_pin` policy (Ancla day-1 probe): a CallContract rule only authorizes
//! while the destination's *resolved* executable hash equals the pinned hash
//! and that hash is not in the revocation registry.
#![no_std]
use soroban_sdk::{
    auth::{Context, ContractContext},
    contract, contractclient, contracterror, contractimpl, contracttype, panic_with_error, Address,
    BytesN, Env, Executable, Vec,
};
use stellar_accounts::{
    policies::Policy,
    smart_account::{ContextRule, ContextRuleType, Signer},
};

#[contractclient(name = "RegistryClient")]
pub trait RegistryIface {
    fn is_revoked(e: Env, wasm_hash: BytesN<32>) -> bool;
    fn is_revoked_by(e: Env, publisher: Address, wasm_hash: BytesN<32>) -> bool;
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct CodePinParams {
    pub target: Address,
    pub pinned: BytesN<32>,
    pub registry: Address,
    /// If set, the code is also refused when this publisher revoked its hash for itself
    /// (`registry.is_revoked_by(publisher, hash)`), in addition to the global `is_revoked`.
    pub trusted_publisher: Option<Address>,
}

#[contracttype]
enum Key {
    Pin(Address, u32),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum CodePinError {
    NotInstalled = 1,
    WrongContext = 2,
    CodeChanged = 3,
    Revoked = 4,
    MissingSigner = 5,
    NotWasm = 6,
    AlreadyInstalled = 7,
    OnlyCallContract = 8,
}

const EXT: u32 = 3_000_000;

pub fn check_code(
    e: &Env,
    target: &Address,
    pinned: &BytesN<32>,
    registry: &Address,
    trusted_publisher: &Option<Address>,
) {
    let h = match target.executable() {
        Some(Executable::Wasm(h)) => h,
        _ => panic_with_error!(e, CodePinError::NotWasm),
    };
    if &h != pinned {
        panic_with_error!(e, CodePinError::CodeChanged)
    }
    let reg = RegistryClient::new(e, registry);
    if reg.is_revoked(&h) {
        panic_with_error!(e, CodePinError::Revoked)
    }
    if let Some(publisher) = trusted_publisher {
        if reg.is_revoked_by(publisher, &h) {
            panic_with_error!(e, CodePinError::Revoked)
        }
    }
}

#[contract]
pub struct CodePinPolicy;

#[contractimpl]
impl Policy for CodePinPolicy {
    type AccountParams = CodePinParams;

    fn enforce(
        e: &Env,
        context: Context,
        authenticated_signers: Vec<Signer>,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();
        let p: CodePinParams = e
            .storage()
            .persistent()
            .get(&Key::Pin(smart_account.clone(), context_rule.id))
            .unwrap_or_else(|| panic_with_error!(e, CodePinError::NotInstalled));
        // A rule with policies defers signer checks to its policies: require all rule signers.
        for s in context_rule.signers.iter() {
            if !authenticated_signers.contains(&s) {
                panic_with_error!(e, CodePinError::MissingSigner)
            }
        }
        let Context::Contract(ContractContext { contract, .. }) = context else {
            panic_with_error!(e, CodePinError::WrongContext)
        };
        if contract != p.target {
            panic_with_error!(e, CodePinError::WrongContext)
        }
        check_code(e, &contract, &p.pinned, &p.registry, &p.trusted_publisher);
    }

    fn install(e: &Env, params: CodePinParams, context_rule: ContextRule, smart_account: Address) {
        smart_account.require_auth();
        if context_rule.context_type != ContextRuleType::CallContract(params.target.clone()) {
            panic_with_error!(e, CodePinError::OnlyCallContract)
        }
        let k = Key::Pin(smart_account, context_rule.id);
        if e.storage().persistent().has(&k) {
            panic_with_error!(e, CodePinError::AlreadyInstalled)
        }
        e.storage().persistent().set(&k, &params);
        e.storage().persistent().extend_ttl(&k, EXT, EXT);
    }

    fn uninstall(e: &Env, context_rule: ContextRule, smart_account: Address) {
        smart_account.require_auth();
        e.storage()
            .persistent()
            .remove(&Key::Pin(smart_account, context_rule.id));
    }
}

#[contractimpl]
impl CodePinPolicy {
    /// The account (via its admin rule) re-pins after reviewing new code.
    pub fn repin(e: Env, smart_account: Address, context_rule_id: u32, new_hash: BytesN<32>) {
        smart_account.require_auth();
        let k = Key::Pin(smart_account, context_rule_id);
        let mut p: CodePinParams = e
            .storage()
            .persistent()
            .get(&k)
            .unwrap_or_else(|| panic_with_error!(&e, CodePinError::NotInstalled));
        p.pinned = new_hash;
        e.storage().persistent().set(&k, &p);
    }
    pub fn get_pin(e: Env, smart_account: Address, context_rule_id: u32) -> Option<CodePinParams> {
        e.storage()
            .persistent()
            .get(&Key::Pin(smart_account, context_rule_id))
    }
}

#[cfg(test)]
mod test;
