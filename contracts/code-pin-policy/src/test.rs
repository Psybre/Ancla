//! T-04 tests for `code-pin-policy`: one test per error 1-8, plus repin / get_pin / happy path.
//! The destination whose code changes is a tipjar fleet instance (v1 -> v2) behind a native
//! Mainspring `Spring` tag (fixtures in `testdata/`, built from mainspring-contracts@e16cbf9).
extern crate std;

use super::*;
use ancla_revocation_registry::{RevocationRegistry, RevocationRegistryClient};
use mainspring_spring::{Spring, SpringClient};
use soroban_sdk::{
    auth::{Context, ContractContext},
    testutils::{Address as _, Ledger as _},
    ContractExecutable, ContractExecutableRef, String, Symbol,
};
use stellar_accounts::smart_account::ContextRuleType;

const V1_WASM: &[u8] = include_bytes!("../testdata/tipjar_v1.wasm");
const V2_WASM: &[u8] = include_bytes!("../testdata/tipjar_v2.wasm");

struct S {
    env: Env,
    policy: CodePinPolicyClient<'static>,
    policy_id: Address,
    registry: RevocationRegistryClient<'static>,
    registry_id: Address,
    admin: Address,
    spring: SpringClient<'static>,
    tag: String,
    v1: BytesN<32>,
    v2: BytesN<32>,
    jar: Address,
    account: Address,
    agent: Signer,
}

fn setup() -> S {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| l.timestamp = 1_000_000);
    let admin = Address::generate(&env);
    let guardian = Address::generate(&env);
    let registry_id = env.register(
        RevocationRegistry,
        (Vec::from_array(&env, [admin.clone()]), 1u32, 100u32),
    );
    let registry = RevocationRegistryClient::new(&env, &registry_id);
    let spring_id = env.register(Spring, (&admin, &guardian));
    let spring = SpringClient::new(&env, &spring_id);
    let v1 = env.deployer().upload_contract_wasm(V1_WASM);
    let v2 = env.deployer().upload_contract_wasm(V2_WASM);
    let tag = String::from_str(&env, "tipjar");
    spring.create_tag(&tag, &v1, &10);
    let token = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    let jar = env
        .deployer()
        .with_address(admin.clone(), BytesN::from_array(&env, &[1; 32]))
        .deploy_contract(
            ContractExecutable::ExternalRef(ContractExecutableRef {
                owner: spring_id,
                tag: tag.clone(),
            }),
            (Address::generate(&env), token),
        );
    let policy_id = env.register(CodePinPolicy, ());
    let policy = CodePinPolicyClient::new(&env, &policy_id);
    S {
        policy,
        policy_id,
        registry,
        registry_id,
        admin,
        spring,
        tag,
        v1,
        v2,
        jar,
        account: Address::generate(&env),
        agent: Signer::Delegated(Address::generate(&env)),
        env,
    }
}

fn flip(s: &S) {
    s.spring.propose(&s.tag, &s.v2);
    s.env.ledger().with_mut(|l| l.timestamp += 11);
    s.spring.execute(&s.tag);
}

fn rule(s: &S, id: u32, ty: ContextRuleType) -> ContextRule {
    ContextRule {
        id,
        context_type: ty,
        name: String::from_str(&s.env, "agent"),
        signers: Vec::from_array(&s.env, [s.agent.clone()]),
        signer_ids: Vec::from_array(&s.env, [0u32]),
        policies: Vec::from_array(&s.env, [s.policy_id.clone()]),
        policy_ids: Vec::from_array(&s.env, [0u32]),
        valid_until: None,
    }
}

fn params(s: &S, pinned: &BytesN<32>) -> CodePinParams {
    CodePinParams {
        target: s.jar.clone(),
        pinned: pinned.clone(),
        registry: s.registry_id.clone(),
        trusted_publisher: None,
    }
}

fn call_ctx(s: &S, contract: &Address) -> Context {
    Context::Contract(ContractContext {
        contract: contract.clone(),
        fn_name: Symbol::new(&s.env, "withdraw"),
        args: Vec::new(&s.env),
    })
}

/// Installs the pin on rule 1 (`CallContract(jar)`), pinned to `pinned`.
fn install(s: &S, pinned: &BytesN<32>) -> ContextRule {
    let r = rule(s, 1, ContextRuleType::CallContract(s.jar.clone()));
    s.policy.install(&params(s, pinned), &r, &s.account);
    r
}

fn signers(s: &S) -> Vec<Signer> {
    Vec::from_array(&s.env, [s.agent.clone()])
}

/// The generated client reports contract errors as `soroban_sdk::Error`.
fn code(c: CodePinError) -> soroban_sdk::Error {
    soroban_sdk::Error::from_contract_error(c as u32)
}

fn enforce(
    s: &S,
    ctx: Context,
    auth: Vec<Signer>,
    r: &ContextRule,
) -> Result<(), soroban_sdk::Error> {
    match s.policy.try_enforce(&ctx, &auth, r, &s.account) {
        Ok(_) => Ok(()),
        Err(Ok(e)) => Err(e),
        Err(Err(e)) => panic!("unexpected host error: {e:?}"),
    }
}

// ---------- happy path and views ----------

#[test]
fn happy_enforce_passes_with_matching_code() {
    let s = setup();
    let r = install(&s, &s.v1);
    assert_eq!(enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r), Ok(()));
}

#[test]
fn get_pin_returns_installed_params_and_none_otherwise() {
    let s = setup();
    assert_eq!(s.policy.get_pin(&s.account, &1), None);
    install(&s, &s.v1);
    assert_eq!(s.policy.get_pin(&s.account, &1), Some(params(&s, &s.v1)));
    assert_eq!(s.policy.get_pin(&s.account, &2), None);
}

#[test]
fn repin_after_code_change_restores_authorization() {
    let s = setup();
    let r = install(&s, &s.v1);
    flip(&s);
    assert_eq!(
        enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r),
        Err(code(CodePinError::CodeChanged))
    );
    s.policy.repin(&s.account, &1, &s.v2);
    assert_eq!(s.policy.get_pin(&s.account, &1).unwrap().pinned, s.v2);
    assert_eq!(enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r), Ok(()));
}

#[test]
fn uninstall_removes_the_pin() {
    let s = setup();
    let r = install(&s, &s.v1);
    s.policy.uninstall(&r, &s.account);
    assert_eq!(s.policy.get_pin(&s.account, &1), None);
}

// ---------- errors 1-8 ----------

#[test]
fn err_1_not_installed() {
    let s = setup();
    let r = rule(&s, 1, ContextRuleType::CallContract(s.jar.clone()));
    assert_eq!(
        enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r),
        Err(code(CodePinError::NotInstalled))
    );
    // repin on a rule that was never installed fails with the same code
    assert_eq!(
        s.policy.try_repin(&s.account, &1, &s.v2),
        Err(Ok(code(CodePinError::NotInstalled)))
    );
}

#[test]
fn err_2_wrong_context() {
    let s = setup();
    let r = install(&s, &s.v1);
    // a different contract than the target
    let other = Address::generate(&s.env);
    assert_eq!(
        enforce(&s, call_ctx(&s, &other), signers(&s), &r),
        Err(code(CodePinError::WrongContext))
    );
    // not a contract-call context at all
    let create = Context::CreateContractHostFn(soroban_sdk::auth::CreateContractHostFnContext {
        executable: ContractExecutable::Wasm(s.v1.clone()),
        salt: BytesN::from_array(&s.env, &[0; 32]),
    });
    assert_eq!(
        enforce(&s, create, signers(&s), &r),
        Err(code(CodePinError::WrongContext))
    );
}

#[test]
fn err_3_code_changed() {
    let s = setup();
    let r = install(&s, &s.v1);
    flip(&s);
    assert_eq!(
        enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r),
        Err(code(CodePinError::CodeChanged))
    );
}

#[test]
fn err_4_revoked() {
    let s = setup();
    let r = install(&s, &s.v1);
    s.registry.propose_revoke(&s.admin, &s.v1);
    assert_eq!(
        enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r),
        Err(code(CodePinError::Revoked))
    );
}

#[test]
fn trusted_publisher_self_revoke_blocks_only_when_trusted() {
    let s = setup();
    let publisher = Address::generate(&s.env);
    let r = rule(&s, 1, ContextRuleType::CallContract(s.jar.clone()));
    let mut p = params(&s, &s.v1);
    p.trusted_publisher = Some(publisher.clone());
    s.policy.install(&p, &r, &s.account);
    // before the self-revoke the call passes
    assert_eq!(enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r), Ok(()));
    s.registry.self_revoke(&publisher, &s.v1);
    assert_eq!(
        enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r),
        Err(code(CodePinError::Revoked))
    );
}

#[test]
fn untrusted_publisher_self_revoke_is_ignored() {
    let s = setup();
    let publisher = Address::generate(&s.env);
    let r = install(&s, &s.v1); // no trusted publisher
    s.registry.self_revoke(&publisher, &s.v1);
    assert_eq!(enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r), Ok(()));
}

#[test]
fn err_5_missing_signer() {
    let s = setup();
    let r = install(&s, &s.v1);
    assert_eq!(
        enforce(&s, call_ctx(&s, &s.jar), Vec::new(&s.env), &r),
        Err(code(CodePinError::MissingSigner))
    );
}

#[test]
fn err_6_not_wasm() {
    let s = setup();
    // target is a Stellar Asset Contract (not Wasm); install is allowed, enforce fails closed
    let sac = s
        .env
        .register_stellar_asset_contract_v2(Address::generate(&s.env))
        .address();
    let r = rule(&s, 1, ContextRuleType::CallContract(sac.clone()));
    let p = CodePinParams {
        target: sac.clone(),
        pinned: s.v1.clone(),
        registry: s.registry_id.clone(),
        trusted_publisher: None,
    };
    s.policy.install(&p, &r, &s.account);
    assert_eq!(
        enforce(&s, call_ctx(&s, &sac), signers(&s), &r),
        Err(code(CodePinError::NotWasm))
    );
}

#[test]
fn err_7_already_installed() {
    let s = setup();
    let r = install(&s, &s.v1);
    assert_eq!(
        s.policy.try_install(&params(&s, &s.v1), &r, &s.account),
        Err(Ok(code(CodePinError::AlreadyInstalled)))
    );
}

#[test]
fn err_8_only_call_contract() {
    let s = setup();
    for ty in [
        ContextRuleType::Default,
        // CallContract for a different address than params.target is also rejected
        ContextRuleType::CallContract(Address::generate(&s.env)),
    ] {
        let r = rule(&s, 1, ty);
        assert_eq!(
            s.policy.try_install(&params(&s, &s.v1), &r, &s.account),
            Err(Ok(code(CodePinError::OnlyCallContract)))
        );
    }
}

// ---------- storage and auth ----------

#[test]
fn pins_are_persistent_with_extended_ttl() {
    use soroban_sdk::testutils::storage::Persistent as _;
    let s = setup();
    install(&s, &s.v1);
    s.env.as_contract(&s.policy_id, || {
        let k = Key::Pin(s.account.clone(), 1);
        assert!(s.env.storage().persistent().has(&k));
        assert!(!s.env.storage().temporary().has(&k));
        assert!(s.env.storage().persistent().get_ttl(&k) >= EXT);
    });
}

#[test]
fn state_changing_calls_require_the_accounts_auth() {
    // no mocked auths: install/repin/uninstall/enforce all need `smart_account.require_auth()`
    let env = Env::default();
    let policy_id = env.register(CodePinPolicy, ());
    let policy = CodePinPolicyClient::new(&env, &policy_id);
    let acct = Address::generate(&env);
    let target = Address::generate(&env);
    let r = ContextRule {
        id: 1,
        context_type: ContextRuleType::CallContract(target.clone()),
        name: String::from_str(&env, "r"),
        signers: Vec::new(&env),
        signer_ids: Vec::new(&env),
        policies: Vec::new(&env),
        policy_ids: Vec::new(&env),
        valid_until: None,
    };
    let p = CodePinParams {
        target,
        pinned: BytesN::from_array(&env, &[1; 32]),
        registry: Address::generate(&env),
        trusted_publisher: None,
    };
    assert!(policy.try_install(&p, &r, &acct).is_err());
    assert!(policy
        .try_repin(&acct, &1, &BytesN::from_array(&env, &[2; 32]))
        .is_err());
    assert!(policy.try_uninstall(&r, &acct).is_err());
}

// ---------- T-12 follow-up: suspension boundary, failing registry, local cost ----------

const U: u32 = 50; // suspension end (inclusive), set at ledger 0

fn seq(s: &S, n: u32) {
    s.env.ledger().with_mut(|l| l.sequence_number = n);
}

#[test]
fn suspension_boundary_blocks_at_u_minus_1_and_u_and_recovers_at_u_plus_1() {
    let s = setup();
    let r = install(&s, &s.v1);
    s.registry.suspend(&s.admin, &s.v1, &U);
    for n in [U - 1, U] {
        seq(&s, n);
        assert_eq!(
            enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r),
            Err(code(CodePinError::Revoked)),
            "blocked at ledger {n}"
        );
    }
    seq(&s, U + 1);
    assert_eq!(enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r), Ok(()));
}

#[test]
fn suspension_boundary_with_trusted_publisher_configured() {
    let s = setup();
    let publisher = Address::generate(&s.env);
    let r = rule(&s, 1, ContextRuleType::CallContract(s.jar.clone()));
    let mut p = params(&s, &s.v1);
    p.trusted_publisher = Some(publisher);
    s.policy.install(&p, &r, &s.account);
    s.registry.suspend(&s.admin, &s.v1, &U);
    seq(&s, U);
    assert_eq!(
        enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r),
        Err(code(CodePinError::Revoked))
    );
    seq(&s, U + 1);
    assert_eq!(enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r), Ok(()));
}

#[test]
fn permanent_revocation_survives_the_end_of_a_suspension() {
    let s = setup();
    let r = install(&s, &s.v1);
    s.registry.suspend(&s.admin, &s.v1, &U);
    s.registry.propose_revoke(&s.admin, &s.v1); // threshold 1 => permanent
    for n in [U - 1, U, U + 1, U + 1000] {
        seq(&s, n);
        assert_eq!(
            enforce(&s, call_ctx(&s, &s.jar), signers(&s), &r),
            Err(code(CodePinError::Revoked)),
            "ledger {n}"
        );
    }
}

#[contract]
pub struct PanicRegistry;
#[contractimpl]
impl PanicRegistry {
    pub fn is_revoked(_e: Env, _h: BytesN<32>) -> bool {
        panic!("registry unavailable")
    }
    pub fn is_revoked_by(_e: Env, _p: Address, _h: BytesN<32>) -> bool {
        panic!("registry unavailable")
    }
}

/// A failing registry lookup (contract that traps, or an address that is not a contract) must reject
/// the authorization and leave the stored pin untouched.
#[test]
fn failing_registry_lookup_rejects_without_persistent_effects() {
    for kind in 0..3 {
        let s = setup();
        let bad_registry = match kind {
            0 => s.env.register(PanicRegistry, ()),
            _ => Address::generate(&s.env), // not a contract
        };
        let r = rule(&s, 1, ContextRuleType::CallContract(s.jar.clone()));
        let mut p = params(&s, &s.v1);
        p.registry = bad_registry;
        if kind == 2 {
            p.trusted_publisher = Some(Address::generate(&s.env));
        }
        s.policy.install(&p, &r, &s.account);
        let before = s.policy.get_pin(&s.account, &1);
        let res = s
            .policy
            .try_enforce(&call_ctx(&s, &s.jar), &signers(&s), &r, &s.account);
        assert!(
            res.is_err() || matches!(res, Ok(Err(_))),
            "case {kind}: authorization must not be granted"
        );
        assert!(!matches!(res, Ok(Ok(()))), "case {kind}");
        assert_eq!(
            s.policy.get_pin(&s.account, &1),
            before,
            "case {kind}: pin unchanged"
        );
    }
}

/// Local cost (testutils native instructions: a lower bound, NOT network numbers).
#[test]
fn measure_local_cost_of_enforce_with_and_without_trusted_publisher() {
    let mut row = std::vec::Vec::new();
    for with_pub in [false, true] {
        let s = setup();
        let r = rule(&s, 1, ContextRuleType::CallContract(s.jar.clone()));
        let mut p = params(&s, &s.v1);
        if with_pub {
            p.trusted_publisher = Some(Address::generate(&s.env));
        }
        s.policy.install(&p, &r, &s.account);
        s.env.cost_estimate().budget().reset_default();
        s.policy
            .enforce(&call_ctx(&s, &s.jar), &signers(&s), &r, &s.account);
        row.push(s.env.cost_estimate().budget().cpu_instruction_cost());
    }
    std::println!(
        "COST policy enforce: without_publisher={} with_publisher={} delta={}",
        row[0],
        row[1],
        row[1] as i64 - row[0] as i64
    );
    assert!(row[1] > row[0]);
}
