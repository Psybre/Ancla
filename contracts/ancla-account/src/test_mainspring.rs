//! T-04: local integration of `ancla-account` with Mainspring (CAP-85 tag owner), mirroring the
//! PoC probes p1/p3/p4 (reference/poc/contracts/mainspring/ancla_probe.rs). Local testutils only,
//! not testnet. Probe p5 (no system `executable_update` event on a tag flip) is NOT reproduced here:
//! the local host does not emit that system event even for `pin()`, so it has no valid control
//! locally; it stays evidenced only by the testnet tx in PLAN 8.2 (chequeo 2d).
extern crate std;

use crate::test::*;
use crate::*;
use mainspring_spring::SpringClient;
use soroban_sdk::{contract, contractimpl, testutils::Ledger as _};

mod tipjar {
    soroban_sdk::contractimport!(file = "testdata/tipjar_v1.wasm");
}

#[contract]
pub struct Driver;

#[contractimpl]
impl Driver {
    /// One invocation: read the resolved hash, flip the tag, read it again.
    pub fn probe(
        e: Env,
        acct: Address,
        jar: Address,
        spring: Address,
        tag: String,
    ) -> (Option<BytesN<32>>, Option<BytesN<32>>, u32, u32) {
        let a = PinnedAccountClient::new(&e, &acct);
        let j = tipjar::Client::new(&e, &jar);
        let (h1, v1) = (a.resolved_hash(&jar), j.version());
        SpringClient::new(&e, &spring).execute(&tag);
        (h1, a.resolved_hash(&jar), v1, j.version())
    }
    /// Flip the tag, then abort: the whole invocation (tag flip included) must revert.
    pub fn flip_then_panic(e: Env, spring: Address, tag: String) {
        SpringClient::new(&e, &spring).execute(&tag);
        panic!("invariant failed");
    }
}

fn queue(s: &S, hash: &BytesN<32>) {
    s.spring.propose(&s.tag, hash);
    s.env.ledger().with_mut(|l| l.timestamp += 11);
}

#[test]
fn pin_check_passes_before_the_flip_and_fails_after() {
    let s = setup();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    let c = [ctx(&s.jar, "withdraw", &s.env)];
    assert_eq!(check(&s, &c), Ok(()));
    flip(&s);
    // the very same authorization attempt, no new signature, is now rejected
    expect(check(&s, &c), PinError::AcctCodeChanged);
}

#[test]
fn same_invocation_sees_a_then_b() {
    let s = setup();
    queue(&s, &s.v2);
    let d = s.env.register(Driver, ());
    let (h1, h2, v1, v2) =
        DriverClient::new(&s.env, &d).probe(&s.acct, &s.jar, &s.spring.address, &s.tag);
    assert_eq!((h1, h2), (Some(s.v1.clone()), Some(s.v2.clone())));
    assert_eq!((v1, v2), (1, 2));
}

#[test]
fn abort_after_flip_reverts_the_tag() {
    let s = setup();
    queue(&s, &s.v2);
    let d = s.env.register(Driver, ());
    let r = DriverClient::new(&s.env, &d).try_flip_then_panic(&s.spring.address, &s.tag);
    assert!(r.is_err());
    assert_eq!(s.acct_client.resolved_hash(&s.jar), Some(s.v1.clone()));
}

/// Mainspring does not stop downgrades; Ancla's pin/registry is what blocks them.
#[test]
fn downgrade_to_a_revoked_hash_is_blocked_by_the_account() {
    let s = setup();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    flip(&s);
    // Mainspring accepts proposing the old hash again (no downgrade protection)...
    s.registry.propose_revoke(&s.admin, &s.v1);
    assert!(s.spring.try_propose(&s.tag, &s.v1).is_ok());
    s.env.ledger().with_mut(|l| l.timestamp += 11);
    s.spring.execute(&s.tag);
    assert_eq!(s.acct_client.resolved_hash(&s.jar), Some(s.v1.clone()));
    // ...but the account, pinned to v1 and with v1 revoked, refuses to authorize it.
    expect(
        check(&s, &[ctx(&s.jar, "withdraw", &s.env)]),
        PinError::AcctRevoked,
    );
}

#[test]
fn downgrade_to_an_old_hash_fails_the_pin_of_the_new_one() {
    let s = setup();
    flip(&s);
    s.acct_client.set_account_pin(&s.jar, &s.v2); // user reviewed and pinned v2
    queue(&s, &s.v1);
    s.spring.execute(&s.tag); // rollback to v1
    expect(
        check(&s, &[ctx(&s.jar, "withdraw", &s.env)]),
        PinError::AcctCodeChanged,
    );
}
