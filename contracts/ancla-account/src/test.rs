//! T-03 tests for `ancla-account`: one test per error code 101-112 plus happy paths.
//!
//! The destination whose code changes is a Mainspring-style fleet instance (tipjar v1 -> v2,
//! prebuilt Wasm fixtures in `testdata/`, built from mainspring-contracts@e16cbf9) whose tag is
//! owned by a native `Spring`. `__check_auth` is exercised directly with
//! `Env::try_invoke_contract_check_auth`, with a `Delegated` owner signer on the Default rule.
extern crate std;

use super::*;
use ancla_revocation_registry::{RevocationRegistry, RevocationRegistryClient};
use mainspring_spring::{Spring, SpringClient};
use soroban_sdk::{
    auth::{Context, ContractContext},
    contract, contractimpl,
    testutils::{Address as _, Events as _, Ledger as _},
    Bytes, ContractExecutable, ContractExecutableRef, InvokeError,
};

pub(crate) const V1_WASM: &[u8] = include_bytes!("../testdata/tipjar_v1.wasm");
pub(crate) const V2_WASM: &[u8] = include_bytes!("../testdata/tipjar_v2.wasm");

/// Minimal stand-in for a Trustless Work escrow: only `get_escrow().roles.receiver`.
#[contract]
pub struct MockEscrow;

#[contractimpl]
impl MockEscrow {
    pub fn __constructor(e: Env, receiver: Address) {
        e.storage()
            .instance()
            .set(&Symbol::new(&e, "receiver"), &receiver);
    }
    pub fn get_escrow(e: Env) -> Map<Symbol, Val> {
        let receiver: Address = e
            .storage()
            .instance()
            .get(&Symbol::new(&e, "receiver"))
            .unwrap();
        let roles = Map::<Symbol, Val>::from_array(
            &e,
            [(Symbol::new(&e, "receiver"), receiver.into_val(&e))],
        );
        Map::<Symbol, Val>::from_array(&e, [(Symbol::new(&e, "roles"), roles.into_val(&e))])
    }
}

pub(crate) struct S {
    pub(crate) env: Env,
    pub(crate) owner: Address,
    pub(crate) admin: Address,
    pub(crate) acct: Address,
    pub(crate) acct_client: PinnedAccountClient<'static>,
    pub(crate) registry: RevocationRegistryClient<'static>,
    pub(crate) spring: SpringClient<'static>,
    pub(crate) tag: String,
    pub(crate) v1: BytesN<32>,
    pub(crate) v2: BytesN<32>,
    pub(crate) jar: Address,
}

pub(crate) fn setup() -> S {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| l.timestamp = 1_000_000);
    let admin = Address::generate(&env);
    let guardian = Address::generate(&env);
    let owner = Address::generate(&env);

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
                owner: spring_id.clone(),
                tag: tag.clone(),
            }),
            (owner.clone(), token),
        );

    let signers = Vec::from_array(&env, [Signer::Delegated(owner.clone())]);
    let acct = env.register(
        PinnedAccount,
        (
            String::from_str(&env, "owner"),
            signers,
            Map::<Address, Val>::new(&env),
            registry_id,
        ),
    );
    let acct_client = PinnedAccountClient::new(&env, &acct);
    S {
        env,
        owner,
        admin,
        acct,
        acct_client,
        registry,
        spring,
        tag,
        v1,
        v2,
        jar,
    }
}

/// Mainspring flips the tag v1 -> v2 (propose, wait out the timelock, execute).
pub(crate) fn flip(s: &S) {
    s.spring.propose(&s.tag, &s.v2);
    s.env.ledger().with_mut(|l| l.timestamp += 11);
    s.spring.execute(&s.tag);
}

pub(crate) fn ctx(contract: &Address, f: &str, e: &Env) -> Context {
    Context::Contract(ContractContext {
        contract: contract.clone(),
        fn_name: Symbol::new(e, f),
        args: Vec::new(e),
    })
}

pub(crate) type CheckResult = Result<(), Result<PinError, InvokeError>>;

/// Runs the account's real `__check_auth` for the given contexts, all on the Default rule (id 0).
pub(crate) fn check(s: &S, contexts: &[Context]) -> CheckResult {
    let e = &s.env;
    let mut signers = Map::new(e);
    signers.set(Signer::Delegated(s.owner.clone()), Bytes::new(e));
    let mut ids = Vec::new(e);
    for _ in contexts {
        ids.push_back(0u32);
    }
    let payload = AuthPayload {
        signers,
        context_rule_ids: ids,
    };
    e.try_invoke_contract_check_auth::<PinError>(
        &s.acct,
        &BytesN::from_array(e, &[7; 32]),
        payload.into_val(e),
        &Vec::from_slice(e, contexts),
    )
}

pub(crate) fn expect_ok(r: CheckResult) {
    assert_eq!(r, Ok(()));
}

pub(crate) fn expect(r: CheckResult, code: PinError) {
    assert_eq!(r, Err(Ok(code)));
}

pub(crate) fn sac(s: &S) -> Address {
    s.env
        .register_stellar_asset_contract_v2(Address::generate(&s.env))
        .address()
}

pub(crate) fn escrow(s: &S, receiver: &Address) -> Address {
    s.env.register(MockEscrow, (receiver,))
}

// ---------- happy paths ----------

#[test]
fn happy_default_rule_without_pins_passes() {
    let s = setup();
    assert_eq!(check(&s, &[ctx(&s.jar, "withdraw", &s.env)]), Ok(()));
}

#[test]
fn happy_account_pin_passes_while_code_matches() {
    let s = setup();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    assert_eq!(check(&s, &[ctx(&s.jar, "withdraw", &s.env)]), Ok(()));
    // re-pinning to the new code after the flip lets the same call through again
    flip(&s);
    s.acct_client.set_account_pin(&s.jar, &s.v2);
    assert_eq!(check(&s, &[ctx(&s.jar, "withdraw", &s.env)]), Ok(()));
}

#[test]
fn happy_guard_allows_listed_hash() {
    let s = setup();
    let fns = Vec::from_array(&s.env, [Symbol::new(&s.env, "withdraw")]);
    s.acct_client
        .set_guard(&fns, &Vec::from_array(&s.env, [s.v1.clone()]));
    assert_eq!(check(&s, &[ctx(&s.jar, "withdraw", &s.env)]), Ok(()));
}

#[test]
fn happy_receiver_pin_allows_release_and_approve_and_release() {
    let s = setup();
    let esc = escrow(&s, &s.jar);
    s.acct_client.pin_receiver(&esc, &s.v1);
    assert_eq!(check(&s, &[ctx(&esc, "release_funds", &s.env)]), Ok(()));
    assert_eq!(
        check(&s, &[ctx(&esc, "approve_and_release_milestones", &s.env)]),
        Ok(())
    );
}

// ---------- account pins: 101-103 ----------

#[test]
fn err_101_acct_code_changed() {
    let s = setup();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    flip(&s);
    expect(
        check(&s, &[ctx(&s.jar, "withdraw", &s.env)]),
        PinError::AcctCodeChanged,
    );
}

#[test]
fn err_102_acct_revoked() {
    let s = setup();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    s.registry.propose_revoke(&s.admin, &s.v1);
    expect(
        check(&s, &[ctx(&s.jar, "withdraw", &s.env)]),
        PinError::AcctRevoked,
    );
}

#[test]
fn err_103_acct_not_wasm() {
    let s = setup();
    let token = sac(&s);
    s.acct_client.set_account_pin(&token, &s.v1);
    expect(
        check(&s, &[ctx(&token, "transfer", &s.env)]),
        PinError::AcctNotWasm,
    );
}

/// The pin is checked before any context rule, so another rule cannot bypass it (PLAN 4.3).
#[test]
fn account_pin_applies_whatever_rule_is_selected() {
    let s = setup();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    s.registry.propose_revoke(&s.admin, &s.v1);
    // Even a context for an unrelated function on the pinned contract is blocked.
    expect(
        check(&s, &[ctx(&s.jar, "tip", &s.env)]),
        PinError::AcctRevoked,
    );
    // A contract that is not pinned is unaffected.
    let other = sac(&s);
    assert_eq!(check(&s, &[ctx(&other, "transfer", &s.env)]), Ok(()));
}

// ---------- guard: 104-106 ----------

#[test]
fn err_104_guard_not_wasm() {
    let s = setup();
    let token = sac(&s);
    let fns = Vec::from_array(&s.env, [Symbol::new(&s.env, "transfer")]);
    s.acct_client
        .set_guard(&fns, &Vec::from_array(&s.env, [s.v1.clone()]));
    expect(
        check(&s, &[ctx(&token, "transfer", &s.env)]),
        PinError::GuardNotWasm,
    );
}

#[test]
fn err_105_guard_not_allowed() {
    let s = setup();
    let fns = Vec::from_array(&s.env, [Symbol::new(&s.env, "withdraw")]);
    s.acct_client
        .set_guard(&fns, &Vec::from_array(&s.env, [s.v2.clone()]));
    expect(
        check(&s, &[ctx(&s.jar, "withdraw", &s.env)]),
        PinError::GuardNotAllowed,
    );
}

#[test]
fn err_106_guard_revoked() {
    let s = setup();
    let fns = Vec::from_array(&s.env, [Symbol::new(&s.env, "withdraw")]);
    s.acct_client
        .set_guard(&fns, &Vec::from_array(&s.env, [s.v1.clone()]));
    s.registry.propose_revoke(&s.admin, &s.v1);
    expect(
        check(&s, &[ctx(&s.jar, "withdraw", &s.env)]),
        PinError::GuardRevoked,
    );
}

// ---------- receiver pins: 107-112 ----------

#[test]
fn err_107_rcv_no_pin() {
    let s = setup();
    let esc = escrow(&s, &s.jar);
    expect(
        check(&s, &[ctx(&esc, "release_funds", &s.env)]),
        PinError::RcvNoPin,
    );
}

/// 108 cannot happen through the public API (a Wasm receiver never stops being Wasm), so the
/// pin is written straight into storage to prove the check fails closed.
#[test]
fn err_108_rcv_not_wasm() {
    let s = setup();
    let esc = escrow(&s, &s.jar);
    let not_wasm = sac(&s);
    s.env.as_contract(&s.acct, || {
        let mut m = Map::<Address, RcvPin>::new(&s.env);
        m.set(
            esc.clone(),
            RcvPin {
                receiver: not_wasm,
                hash: s.v1.clone(),
            },
        );
        s.env.storage().instance().set(&Key::RcvPins, &m);
    });
    expect(
        check(&s, &[ctx(&esc, "release_funds", &s.env)]),
        PinError::RcvNotWasm,
    );
}

#[test]
fn err_109_rcv_code_changed() {
    let s = setup();
    let esc = escrow(&s, &s.jar);
    s.acct_client.pin_receiver(&esc, &s.v1);
    flip(&s);
    expect(
        check(&s, &[ctx(&esc, "release_funds", &s.env)]),
        PinError::RcvCodeChanged,
    );
    // re-pinning to what the receiver runs now (explicit consent) unblocks the release
    s.acct_client.pin_receiver(&esc, &s.v2);
    assert_eq!(check(&s, &[ctx(&esc, "release_funds", &s.env)]), Ok(()));
}

#[test]
fn err_110_rcv_revoked() {
    let s = setup();
    let esc = escrow(&s, &s.jar);
    s.acct_client.pin_receiver(&esc, &s.v1);
    s.registry.propose_revoke(&s.admin, &s.v1);
    expect(
        check(&s, &[ctx(&esc, "release_funds", &s.env)]),
        PinError::RcvRevoked,
    );
}

#[test]
fn err_111_rcv_not_contract() {
    let s = setup();
    // a classic (G) account as receiver has no executable
    let esc = escrow(&s, &Address::generate(&s.env));
    let r = s.acct_client.try_pin_receiver(&esc, &s.v1);
    assert_eq!(r, Err(Ok(PinError::RcvNotContract.into())));
}

#[test]
fn err_112_rcv_hash_mismatch() {
    let s = setup();
    let esc = escrow(&s, &s.jar);
    let r = s.acct_client.try_pin_receiver(&esc, &s.v2); // receiver resolves to v1 today
    assert_eq!(r, Err(Ok(PinError::RcvHashMismatch.into())));
}

// ---------- views, events, admin auth ----------

#[test]
fn resolved_hash_follows_the_tag_and_is_none_for_non_wasm() {
    let s = setup();
    assert_eq!(s.acct_client.resolved_hash(&s.jar), Some(s.v1.clone()));
    flip(&s);
    assert_eq!(s.acct_client.resolved_hash(&s.jar), Some(s.v2.clone()));
    assert_eq!(s.acct_client.resolved_hash(&sac(&s)), None);
    assert_eq!(
        s.acct_client.resolved_hash(&Address::generate(&s.env)),
        None
    );
}

#[test]
fn admin_functions_publish_events() {
    let s = setup();
    let has = |s: &S, name: &str| {
        let evs = s.env.events().all();
        let n = evs
            .events()
            .iter()
            .filter(|ev| std::format!("{ev:?}").contains(name))
            .count();
        n
    };
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    assert_eq!(has(&s, "pinned"), 1);
    let fns = Vec::from_array(&s.env, [Symbol::new(&s.env, "withdraw")]);
    s.acct_client
        .set_guard(&fns, &Vec::from_array(&s.env, [s.v1.clone()]));
    assert_eq!(has(&s, "guard_set"), 1);
    let esc = escrow(&s, &s.jar);
    s.acct_client.pin_receiver(&esc, &s.v1);
    assert_eq!(has(&s, "receiver_pinned"), 1);
}

#[test]
fn admin_functions_require_the_accounts_own_auth() {
    let s = setup();
    // fresh Env without mocked auths: the call must be rejected
    let env = Env::default();
    let acct = env.register(
        PinnedAccount,
        (
            String::from_str(&env, "owner"),
            Vec::from_array(&env, [Signer::Delegated(Address::generate(&env))]),
            Map::<Address, Val>::new(&env),
            Address::generate(&env),
        ),
    );
    let c = PinnedAccountClient::new(&env, &acct);
    let target = Address::generate(&env);
    assert!(c
        .try_set_account_pin(&target, &BytesN::from_array(&env, &[0; 32]))
        .is_err());
    assert!(c.try_set_guard(&Vec::new(&env), &Vec::new(&env)).is_err());
    // and with the account's auth mocked it works
    assert!(s
        .acct_client
        .try_set_guard(&Vec::new(&s.env), &Vec::new(&s.env))
        .is_ok());
}

// ---------- T-11: trusted publisher per pin ----------

#[test]
fn publisher_self_revoke_blocks_account_pin() {
    let s = setup();
    let publisher = Address::generate(&s.env);
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    s.acct_client.set_pin_publisher(&s.jar, &publisher);
    expect_ok(check(&s, &[ctx(&s.jar, "withdraw", &s.env)]));
    s.registry.self_revoke(&publisher, &s.v1);
    expect(
        check(&s, &[ctx(&s.jar, "withdraw", &s.env)]),
        PinError::AcctRevoked,
    );
}

#[test]
fn publisher_self_revoke_blocks_guard() {
    let s = setup();
    let publisher = Address::generate(&s.env);
    let fns = Vec::from_array(&s.env, [Symbol::new(&s.env, "withdraw")]);
    s.acct_client
        .set_guard(&fns, &Vec::from_array(&s.env, [s.v1.clone()]));
    s.acct_client.set_guard_publisher(&publisher);
    s.registry.self_revoke(&publisher, &s.v1);
    expect(
        check(&s, &[ctx(&s.jar, "withdraw", &s.env)]),
        PinError::GuardRevoked,
    );
}

#[test]
fn publisher_self_revoke_blocks_receiver_pin() {
    let s = setup();
    let publisher = Address::generate(&s.env);
    let esc = escrow(&s, &s.jar);
    s.acct_client.pin_receiver(&esc, &s.v1);
    s.acct_client.set_receiver_publisher(&esc, &publisher);
    s.registry.self_revoke(&publisher, &s.v1);
    expect(
        check(&s, &[ctx(&esc, "release_funds", &s.env)]),
        PinError::RcvRevoked,
    );
}

#[test]
fn self_revoke_by_unrelated_publisher_or_without_publisher_is_ignored() {
    let s = setup();
    let publisher = Address::generate(&s.env);
    let other = Address::generate(&s.env);
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    // no publisher configured: self-revoke has no effect
    s.registry.self_revoke(&publisher, &s.v1);
    expect_ok(check(&s, &[ctx(&s.jar, "withdraw", &s.env)]));
    // publisher configured, but a different one revoked
    s.acct_client.set_pin_publisher(&s.jar, &other);
    expect_ok(check(&s, &[ctx(&s.jar, "withdraw", &s.env)]));
    // clear_publishers removes the trust
    s.acct_client.set_pin_publisher(&s.jar, &publisher);
    s.acct_client.clear_publishers();
    expect_ok(check(&s, &[ctx(&s.jar, "withdraw", &s.env)]));
    assert!(s.acct_client.publishers().0.is_empty());
}

#[test]
fn publisher_admin_functions_require_the_accounts_own_auth() {
    let s = setup();
    let p = Address::generate(&s.env);
    s.acct_client.set_pin_publisher(&s.jar, &p);
    s.acct_client.set_guard_publisher(&p);
    s.acct_client.set_receiver_publisher(&s.jar, &p);
    let auths = s.env.auths();
    assert!(auths.iter().all(|(a, _)| *a == s.acct));
    assert_eq!(s.acct_client.publishers().2, Some(p));
}
