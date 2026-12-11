//! T-10 tests: governance of the revocation registry v1 (self-revoke, 1-of-N suspension with
//! expiry, M-of-N permanent revocation) and the adversarial cases listed in AGENTS 3.4 (6).
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{
        storage::Persistent as _, Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke,
    },
    IntoVal,
};

const MAX: u32 = 100;

struct S {
    e: Env,
    id: Address,
    c: RevocationRegistryClient<'static>,
    m: [Address; 3],
}

/// 2-of-3 council, max suspension 100 ledgers, ledger sequence 1000.
fn setup() -> S {
    let e = Env::default();
    e.mock_all_auths();
    e.ledger().with_mut(|l| l.sequence_number = 1000);
    let m = [
        Address::generate(&e),
        Address::generate(&e),
        Address::generate(&e),
    ];
    let id = e.register(
        RevocationRegistry,
        (Vec::from_array(&e, m.clone()), 2u32, MAX),
    );
    let c = RevocationRegistryClient::new(&e, &id);
    S { e, id, c, m }
}

fn h(e: &Env, b: u8) -> BytesN<32> {
    BytesN::from_array(e, &[b; 32])
}

fn code(c: RegistryError) -> soroban_sdk::Error {
    soroban_sdk::Error::from_contract_error(c as u32)
}

fn seq(s: &S, n: u32) {
    s.e.ledger().with_mut(|l| l.sequence_number = n);
}

fn event_count(s: &S, name: &str) -> usize {
    s.e.events()
        .all()
        .events()
        .iter()
        .filter(|ev| std::format!("{ev:?}").contains(name))
        .count()
}

// ---------- constructor / views ----------

#[test]
fn views_report_the_configuration() {
    let s = setup();
    assert_eq!(s.c.members(), Vec::from_array(&s.e, s.m.clone()));
    assert_eq!(s.c.threshold(), 2);
    assert_eq!(s.c.max_suspend_ledgers(), MAX);
    assert!(!s.c.is_revoked(&h(&s.e, 1)));
    assert_eq!(s.c.suspended_until(&h(&s.e, 1)), None);
}

#[test]
fn constructor_rejects_bad_config_201_plus() {
    let e = Env::default();
    let a = Address::generate(&e);
    let b = Address::generate(&e);
    let bad = |members: Vec<Address>, t: u32, max: u32| {
        // register panics (host error) when the constructor fails
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            e.register(RevocationRegistry, (members, t, max));
        }))
        .is_err()
    };
    assert!(bad(Vec::new(&e), 1, 10), "no members");
    assert!(bad(Vec::from_array(&e, [a.clone()]), 0, 10), "threshold 0");
    assert!(
        bad(Vec::from_array(&e, [a.clone()]), 2, 10),
        "threshold > N"
    );
    assert!(
        bad(Vec::from_array(&e, [a.clone(), a.clone()]), 1, 10),
        "duplicate"
    );
    assert!(
        bad(Vec::from_array(&e, [a.clone(), b.clone()]), 1, 0),
        "zero max suspension"
    );
    assert!(!bad(Vec::from_array(&e, [a, b]), 2, 10), "valid config");
}

// ---------- self revoke ----------

#[test]
fn self_revoke_is_scoped_to_the_publisher_and_does_not_touch_is_revoked() {
    let s = setup();
    let (pa, pb) = (Address::generate(&s.e), Address::generate(&s.e));
    s.c.self_revoke(&pa, &h(&s.e, 1));
    assert_eq!(event_count(&s, "self_revoked"), 1);
    assert!(s.c.is_revoked_by(&pa, &h(&s.e, 1)));
    // griefing: A revoking a hash does not mark it for B, nor globally
    assert!(!s.c.is_revoked_by(&pb, &h(&s.e, 1)));
    assert!(!s.c.is_revoked(&h(&s.e, 1)));
    // and A's revocation of hash 1 says nothing about hash 2
    assert!(!s.c.is_revoked_by(&pa, &h(&s.e, 2)));
}

#[test]
fn self_revoke_needs_the_publishers_own_auth_and_is_idempotent() {
    let e = Env::default();
    let admin = Address::generate(&e);
    let id = e.register(
        RevocationRegistry,
        (Vec::from_array(&e, [admin]), 1u32, MAX),
    );
    let c = RevocationRegistryClient::new(&e, &id);
    let (publisher, stranger) = (Address::generate(&e), Address::generate(&e));
    let hash = h(&e, 5);
    assert!(c.try_self_revoke(&publisher, &hash).is_err(), "no auth");
    e.mock_auths(&[MockAuth {
        address: &stranger,
        invoke: &MockAuthInvoke {
            contract: &id,
            fn_name: "self_revoke",
            args: (publisher.clone(), hash.clone()).into_val(&e),
            sub_invokes: &[],
        },
    }]);
    assert!(
        c.try_self_revoke(&publisher, &hash).is_err(),
        "someone else's auth"
    );
    assert!(!c.is_revoked_by(&publisher, &hash));
    e.mock_all_auths();
    c.self_revoke(&publisher, &hash);
    c.self_revoke(&publisher, &hash);
    assert!(c.is_revoked_by(&publisher, &hash));
}

// ---------- suspension (1-of-N, expiring) ----------

#[test]
fn any_single_member_can_suspend_and_it_expires() {
    let s = setup();
    let hash = h(&s.e, 1);
    s.c.suspend(&s.m[2], &hash, &1050);
    assert_eq!(event_count(&s, "suspended"), 1);
    assert!(s.c.is_revoked(&hash));
    assert!(!s.c.is_permanently_revoked(&hash));
    assert_eq!(s.c.suspended_until(&hash), Some(1050));
    // boundary: still active ON the last ledger, lifted the ledger after
    seq(&s, 1049);
    assert!(s.c.is_revoked(&hash));
    seq(&s, 1050);
    assert!(s.c.is_revoked(&hash), "active on until_ledger (inclusive)");
    seq(&s, 1051);
    assert!(!s.c.is_revoked(&hash), "expired at until_ledger + 1");
}

#[test]
fn suspension_length_bounds_202() {
    let s = setup();
    let hash = h(&s.e, 1);
    // now = 1000: must be in the future and at most MAX ledgers ahead
    for bad in [999u32, 1000] {
        assert_eq!(
            s.c.try_suspend(&s.m[0], &hash, &bad),
            Err(Ok(code(RegistryError::BadSuspension)))
        );
    }
    assert_eq!(
        s.c.try_suspend(&s.m[0], &hash, &(1000 + MAX + 1)),
        Err(Ok(code(RegistryError::BadSuspension)))
    );
    s.c.suspend(&s.m[0], &hash, &(1000 + MAX)); // exactly MAX is allowed
    assert!(s.c.is_revoked(&hash));
}

#[test]
fn an_active_suspension_cannot_be_extended_203_by_the_same_or_another_member() {
    let s = setup();
    let hash = h(&s.e, 1);
    s.c.suspend(&s.m[0], &hash, &1050);
    for who in [0usize, 1] {
        assert_eq!(
            s.c.try_suspend(&s.m[who], &hash, &1100),
            Err(Ok(code(RegistryError::AlreadySuspended)))
        );
    }
    assert_eq!(s.c.suspended_until(&hash), Some(1050));
}

/// Documents the residual griefing risk found while designing T-10: after expiry a member CAN
/// suspend again, so one member could keep a hash suspended by re-suspending every window.
/// The permanent, council-wide answer is M-of-N revocation; T-12 should attack this.
#[test]
fn a_member_can_suspend_again_after_expiry() {
    let s = setup();
    let hash = h(&s.e, 1);
    s.c.suspend(&s.m[0], &hash, &1010);
    seq(&s, 1011);
    assert!(!s.c.is_revoked(&hash));
    s.c.suspend(&s.m[0], &hash, &1100);
    assert!(s.c.is_revoked(&hash));
}

#[test]
fn only_members_can_suspend_201() {
    let s = setup();
    let outsider = Address::generate(&s.e);
    assert_eq!(
        s.c.try_suspend(&outsider, &h(&s.e, 1), &1050),
        Err(Ok(code(RegistryError::NotMember)))
    );
    assert!(!s.c.is_revoked(&h(&s.e, 1)));
}

#[test]
fn suspension_does_not_affect_other_hashes() {
    let s = setup();
    s.c.suspend(&s.m[0], &h(&s.e, 1), &1050);
    assert!(!s.c.is_revoked(&h(&s.e, 2)));
}

// ---------- permanent M-of-N revocation ----------

#[test]
fn m_minus_one_approvals_do_not_revoke_and_m_do() {
    let s = setup(); // 2-of-3
    let hash = h(&s.e, 1);
    s.c.propose_revoke(&s.m[0], &hash);
    assert!(!s.c.is_revoked(&hash), "1 of 2 is not enough");
    assert_eq!(
        s.c.revoke_approvals(&hash),
        Vec::from_array(&s.e, [s.m[0].clone()])
    );
    s.c.approve_revoke(&s.m[1], &hash);
    assert_eq!(event_count(&s, "revoked"), 1);
    assert!(s.c.is_revoked(&hash));
    assert!(s.c.is_permanently_revoked(&hash));
    assert_eq!(s.c.revoke_approvals(&hash).len(), 0, "proposal cleaned up");
}

#[test]
fn permanent_revocation_outlives_everything_and_cannot_be_undone() {
    let s = setup();
    let hash = h(&s.e, 1);
    s.c.propose_revoke(&s.m[0], &hash);
    s.c.approve_revoke(&s.m[1], &hash);
    seq(&s, 1_000_000);
    assert!(s.c.is_revoked(&hash));
    // no further governance action is accepted on a revoked hash (204)
    assert_eq!(
        s.c.try_propose_revoke(&s.m[2], &hash),
        Err(Ok(code(RegistryError::AlreadyRevoked)))
    );
    assert_eq!(
        s.c.try_suspend(&s.m[2], &hash, &1_000_050),
        Err(Ok(code(RegistryError::AlreadyRevoked)))
    );
}

#[test]
fn threshold_one_revokes_on_propose() {
    let e = Env::default();
    e.mock_all_auths();
    let a = Address::generate(&e);
    let id = e.register(
        RevocationRegistry,
        (Vec::from_array(&e, [a.clone()]), 1u32, MAX),
    );
    let c = RevocationRegistryClient::new(&e, &id);
    c.propose_revoke(&a, &h(&e, 1));
    assert!(c.is_permanently_revoked(&h(&e, 1)));
}

#[test]
fn the_same_member_cannot_approve_twice_205() {
    let s = setup();
    let hash = h(&s.e, 1);
    s.c.propose_revoke(&s.m[0], &hash);
    assert_eq!(
        s.c.try_approve_revoke(&s.m[0], &hash),
        Err(Ok(code(RegistryError::AlreadyApproved)))
    );
    assert_eq!(
        s.c.try_propose_revoke(&s.m[0], &hash),
        Err(Ok(code(RegistryError::AlreadyApproved)))
    );
    assert!(!s.c.is_revoked(&hash));
}

#[test]
fn approve_without_a_proposal_206() {
    let s = setup();
    assert_eq!(
        s.c.try_approve_revoke(&s.m[0], &h(&s.e, 1)),
        Err(Ok(code(RegistryError::NoProposal)))
    );
}

#[test]
fn non_members_cannot_propose_or_approve_201() {
    let s = setup();
    let outsider = Address::generate(&s.e);
    let hash = h(&s.e, 1);
    assert_eq!(
        s.c.try_propose_revoke(&outsider, &hash),
        Err(Ok(code(RegistryError::NotMember)))
    );
    s.c.propose_revoke(&s.m[0], &hash);
    assert_eq!(
        s.c.try_approve_revoke(&outsider, &hash),
        Err(Ok(code(RegistryError::NotMember)))
    );
    assert!(!s.c.is_revoked(&hash));
}

#[test]
fn proposals_are_independent_per_hash() {
    let s = setup();
    s.c.propose_revoke(&s.m[0], &h(&s.e, 1));
    s.c.propose_revoke(&s.m[1], &h(&s.e, 2));
    assert!(!s.c.is_revoked(&h(&s.e, 1)) && !s.c.is_revoked(&h(&s.e, 2)));
}

#[test]
fn members_must_authorize_their_own_calls() {
    let e = Env::default();
    let a = Address::generate(&e);
    let id = e.register(
        RevocationRegistry,
        (Vec::from_array(&e, [a.clone()]), 1u32, MAX),
    );
    let c = RevocationRegistryClient::new(&e, &id);
    // no auth at all
    assert!(c.try_suspend(&a, &h(&e, 1), &50).is_err());
    assert!(c.try_propose_revoke(&a, &h(&e, 1)).is_err());
}

// ---------- storage (AGENTS 3.3: persistent with extend_ttl, never temporary) ----------

#[test]
fn everything_is_persistent_with_extended_ttl() {
    let s = setup();
    let (hs, hr, hp) = (h(&s.e, 1), h(&s.e, 2), h(&s.e, 3));
    let publisher = Address::generate(&s.e);
    s.c.suspend(&s.m[0], &hs, &1050);
    s.c.propose_revoke(&s.m[0], &hr);
    s.c.approve_revoke(&s.m[1], &hr);
    s.c.propose_revoke(&s.m[0], &hp); // stays an open proposal
    s.c.self_revoke(&publisher, &hs);
    s.e.as_contract(&s.id, || {
        let keys = [
            Key::Suspended(hs.clone()),
            Key::Revoked(hr.clone()),
            Key::Proposal(hp.clone()),
            Key::RevokedBy(publisher.clone(), hs.clone()),
        ];
        for k in keys {
            assert!(s.e.storage().persistent().has(&k));
            assert!(!s.e.storage().temporary().has(&k));
            assert!(s.e.storage().persistent().get_ttl(&k) >= EXT);
        }
    });
}

// ---------- T-12 follow-up: TTL expiry / archival and local cost ----------

/// LIMIT of testutils (documented, T-12 follow-up 3): the test host does NOT model archival. A persistent
/// entry read after its TTL ran out (here 3 000 010 ledgers later, TTL was 3 000 000) is still returned, so this
/// only proves the revocation is stored as persistent state and kept; it does NOT prove behaviour of archived
/// entries nor of restoring them on the network. That check stays [NO VERIFICADO] (needs a real/preview RPC host).
#[test]
fn testutils_does_not_model_archival_permanent_revocation_still_readable() {
    let s = setup();
    let hash = h(&s.e, 9);
    s.c.propose_revoke(&s.m[0], &hash);
    s.c.approve_revoke(&s.m[1], &hash);
    let ttl = s.e.as_contract(&s.id, || {
        s.e.storage()
            .persistent()
            .get_ttl(&Key::Revoked(hash.clone()))
    });
    assert_eq!(ttl, EXT);
    seq(&s, 1000 + EXT + 10);
    assert!(s.c.is_permanently_revoked(&hash));
    assert!(s.c.is_revoked(&hash));
}

/// Local cost (testutils native, lower bound; NOT network numbers) vs council size N and amount of stored hashes.
#[test]
fn measure_local_cost_by_council_size() {
    for n in [1u32, 5, 10] {
        let e = Env::default();
        e.mock_all_auths();
        e.ledger().with_mut(|l| l.sequence_number = 1000);
        let members: std::vec::Vec<Address> = (0..n).map(|_| Address::generate(&e)).collect();
        let id = e.register(RevocationRegistry, (Vec::from_slice(&e, &members), n, MAX));
        let c = RevocationRegistryClient::new(&e, &id);
        // pre-fill 50 permanently revoked hashes so lookups run against a populated registry
        for b in 0..50u8 {
            let hash = h(&e, b);
            for m in members.iter() {
                if !c.is_permanently_revoked(&hash) {
                    if c.revoke_approvals(&hash).is_empty() {
                        c.propose_revoke(m, &hash);
                    } else {
                        c.approve_revoke(m, &hash);
                    }
                }
            }
        }
        let fresh = h(&e, 200);
        e.cost_estimate().budget().reset_default();
        c.propose_revoke(&members[0], &fresh);
        let first = e.cost_estimate().budget().cpu_instruction_cost();
        for m in members.iter().skip(1).take(members.len().saturating_sub(2)) {
            c.approve_revoke(m, &fresh);
        }
        let last = if n > 1 {
            e.cost_estimate().budget().reset_default();
            c.approve_revoke(&members[members.len() - 1], &fresh);
            std::format!("{}", e.cost_estimate().budget().cpu_instruction_cost())
        } else {
            std::string::String::from("n/a (1-of-1: propose is final)")
        };
        e.cost_estimate().budget().reset_default();
        assert!(c.is_revoked(&h(&e, 7)));
        let q_hit = e.cost_estimate().budget().cpu_instruction_cost();
        e.cost_estimate().budget().reset_default();
        assert!(!c.is_revoked(&h(&e, 201)));
        let q_miss = e.cost_estimate().budget().cpu_instruction_cost();
        e.cost_estimate().budget().reset_default();
        assert!(!c.is_revoked_by(&members[0], &h(&e, 201)));
        let q_by = e.cost_estimate().budget().cpu_instruction_cost();
        std::println!(
            "COST registry N={n} (50 hashes stored): propose={first} final_approval={last} is_revoked(hit)={q_hit} is_revoked(miss)={q_miss} is_revoked_by={q_by}"
        );
        assert!(q_hit > 0 && q_miss > 0);
    }
}
