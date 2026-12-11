//! T-12 follow-up tests (account side): suspension boundary U-1/U/U+1, failing registry lookup, local cost.
extern crate std;

use super::test::*;
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger as _};

const U: u32 = 50; // suspension end (inclusive), set at ledger 0

fn seq(s: &S, n: u32) {
    s.env.ledger().with_mut(|l| l.sequence_number = n);
}

/// The registry reports the hash suspended through U inclusive; at U+1 it is usable again.
fn boundary(s: &S, contexts: &[Context], blocked: PinError) {
    seq(s, U - 1);
    expect(check(s, contexts), blocked);
    seq(s, U);
    expect(check(s, contexts), blocked);
    seq(s, U + 1);
    expect_ok(check(s, contexts));
}

#[test]
fn suspension_boundary_account_pin() {
    let s = setup();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    s.registry.suspend(&s.admin, &s.v1, &U);
    boundary(
        &s,
        &[ctx(&s.jar, "withdraw", &s.env)],
        PinError::AcctRevoked,
    );
}

#[test]
fn suspension_boundary_guard() {
    let s = setup();
    let fns = Vec::from_array(&s.env, [Symbol::new(&s.env, "withdraw")]);
    s.acct_client
        .set_guard(&fns, &Vec::from_array(&s.env, [s.v1.clone()]));
    s.registry.suspend(&s.admin, &s.v1, &U);
    boundary(
        &s,
        &[ctx(&s.jar, "withdraw", &s.env)],
        PinError::GuardRevoked,
    );
}

#[test]
fn suspension_boundary_receiver_pin() {
    let s = setup();
    let esc = escrow(&s, &s.jar);
    s.acct_client.pin_receiver(&esc, &s.v1);
    s.registry.suspend(&s.admin, &s.v1, &U);
    boundary(
        &s,
        &[ctx(&esc, "release_funds", &s.env)],
        PinError::RcvRevoked,
    );
}

#[test]
fn permanent_revocation_survives_the_end_of_a_suspension() {
    let s = setup();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    s.registry.suspend(&s.admin, &s.v1, &U);
    // threshold 1: one propose_revoke makes it permanent (is_revoked stays true after U)
    s.registry.propose_revoke(&s.admin, &s.v1);
    for n in [U - 1, U, U + 1, U + 1000] {
        seq(&s, n);
        expect(
            check(&s, &[ctx(&s.jar, "withdraw", &s.env)]),
            PinError::AcctRevoked,
        );
    }
}

#[test]
fn suspension_boundary_with_trusted_publisher_configured() {
    let s = setup();
    let publisher = Address::generate(&s.env);
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    s.acct_client.set_pin_publisher(&s.jar, &publisher);
    s.registry.suspend(&s.admin, &s.v1, &U);
    boundary(
        &s,
        &[ctx(&s.jar, "withdraw", &s.env)],
        PinError::AcctRevoked,
    );
}

// ---- failing registry lookup: reject, no persistent effects ----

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

type Snapshot = (
    Map<Address, BytesN<32>>,
    Vec<Address>,
    (Vec<Symbol>, Vec<BytesN<32>>),
    (
        Map<Address, Address>,
        Map<Address, Address>,
        Option<Address>,
    ),
    bool,
);
fn snapshot(s: &S) -> Snapshot {
    (
        s.acct_client.account_pins(),
        s.acct_client.receiver_pins().keys(),
        s.acct_client.guard(),
        s.acct_client.publishers(),
        s.registry.is_revoked(&s.v1),
    )
}

fn point_registry_at(s: &S, registry: &Address) {
    s.env.as_contract(&s.acct, || {
        s.env.storage().instance().set(&Key::Registry, registry);
    });
}

fn assert_rejected_without_effects(s: &S, contexts: &[Context]) {
    let before = snapshot(s);
    let r = check(s, contexts);
    assert_ne!(r, Ok(()), "authorization must not be granted");
    assert_eq!(
        snapshot(s),
        before,
        "a failed check must leave no persistent change"
    );
}

#[test]
fn failing_registry_rejects_account_pin_check_without_effects() {
    let s = setup();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    let bad = s.env.register(PanicRegistry, ());
    point_registry_at(&s, &bad);
    assert_rejected_without_effects(&s, &[ctx(&s.jar, "withdraw", &s.env)]);
}

#[test]
fn registry_address_that_is_not_a_contract_rejects() {
    let s = setup();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    point_registry_at(&s, &Address::generate(&s.env));
    assert_rejected_without_effects(&s, &[ctx(&s.jar, "withdraw", &s.env)]);
}

#[test]
fn failing_registry_rejects_guard_and_receiver_checks_without_effects() {
    let s = setup();
    let fns = Vec::from_array(&s.env, [Symbol::new(&s.env, "withdraw")]);
    s.acct_client
        .set_guard(&fns, &Vec::from_array(&s.env, [s.v1.clone()]));
    let esc = escrow(&s, &s.jar);
    s.acct_client.pin_receiver(&esc, &s.v1);
    let bad = s.env.register(PanicRegistry, ());
    point_registry_at(&s, &bad);
    assert_rejected_without_effects(&s, &[ctx(&s.jar, "withdraw", &s.env)]);
    assert_rejected_without_effects(&s, &[ctx(&esc, "release_funds", &s.env)]);
}

#[test]
fn failing_registry_with_trusted_publisher_also_rejects() {
    let s = setup();
    let publisher = Address::generate(&s.env);
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    s.acct_client.set_pin_publisher(&s.jar, &publisher);
    let bad = s.env.register(PanicRegistry, ());
    point_registry_at(&s, &bad);
    assert_rejected_without_effects(&s, &[ctx(&s.jar, "withdraw", &s.env)]);
}

// ---- local cost (testutils native instructions: a lower bound, NOT network numbers) ----

#[test]
fn measure_local_cost_with_and_without_trusted_publisher() {
    for n_ctx in [1usize, 3, 5] {
        let mut row = std::vec::Vec::new();
        for with_pub in [false, true] {
            let s = setup();
            let p = Address::generate(&s.env);
            s.acct_client.set_account_pin(&s.jar, &s.v1);
            if with_pub {
                s.acct_client.set_pin_publisher(&s.jar, &p);
            }
            let ctxs: std::vec::Vec<Context> = (0..n_ctx)
                .map(|_| ctx(&s.jar, "withdraw", &s.env))
                .collect();
            s.env.cost_estimate().budget().reset_default();
            expect_ok(check(&s, &ctxs));
            row.push(s.env.cost_estimate().budget().cpu_instruction_cost());
        }
        std::println!(
            "COST account account-pin contexts={n_ctx}: without_publisher={} with_publisher={} delta={}",
            row[0], row[1], row[1] as i64 - row[0] as i64
        );
        assert!(
            row[1] > row[0],
            "the publisher adds one registry call per check"
        );
    }
}
