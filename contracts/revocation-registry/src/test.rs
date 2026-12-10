//! T-04 tests for the v0 revocation registry (single admin, append-only).
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{storage::Persistent as _, Address as _, Events as _, MockAuth, MockAuthInvoke},
    IntoVal,
};

fn hash(e: &Env, b: u8) -> BytesN<32> {
    BytesN::from_array(e, &[b; 32])
}

fn setup() -> (Env, Address, Address, RevocationRegistryClient<'static>) {
    let e = Env::default();
    e.mock_all_auths();
    let admin = Address::generate(&e);
    let id = e.register(RevocationRegistry, (&admin,));
    let c = RevocationRegistryClient::new(&e, &id);
    (e, admin, id, c)
}

#[test]
fn unknown_hash_is_not_revoked() {
    let (e, _, _, c) = setup();
    assert!(!c.is_revoked(&hash(&e, 1)));
}

#[test]
fn revoke_marks_only_that_hash() {
    let (e, _, _, c) = setup();
    c.revoke(&hash(&e, 1));
    assert!(c.is_revoked(&hash(&e, 1)));
    assert!(!c.is_revoked(&hash(&e, 2)));
}

#[test]
fn revoke_is_append_only_and_idempotent() {
    let (e, _, _, c) = setup();
    c.revoke(&hash(&e, 1));
    // Revoking again is harmless and the hash stays revoked. There is no `unrevoke` entry point:
    // the contract's public API is only __constructor, revoke and is_revoked.
    c.revoke(&hash(&e, 1));
    assert!(c.is_revoked(&hash(&e, 1)));
}

#[test]
fn revoke_requires_the_admin() {
    let e = Env::default();
    let admin = Address::generate(&e);
    let stranger = Address::generate(&e);
    let id = e.register(RevocationRegistry, (&admin,));
    let c = RevocationRegistryClient::new(&e, &id);
    let h = hash(&e, 9);

    // no auth at all
    assert!(c.try_revoke(&h).is_err());
    // auth from someone who is not the admin
    e.mock_auths(&[MockAuth {
        address: &stranger,
        invoke: &MockAuthInvoke {
            contract: &id,
            fn_name: "revoke",
            args: (h.clone(),).into_val(&e),
            sub_invokes: &[],
        },
    }]);
    assert!(c.try_revoke(&h).is_err());
    assert!(!c.is_revoked(&h));
    // the admin can
    e.mock_auths(&[MockAuth {
        address: &admin,
        invoke: &MockAuthInvoke {
            contract: &id,
            fn_name: "revoke",
            args: (h.clone(),).into_val(&e),
            sub_invokes: &[],
        },
    }]);
    c.revoke(&h);
    assert!(c.is_revoked(&h));
}

#[test]
fn revoke_publishes_a_revoked_event() {
    let (e, _, _, c) = setup();
    c.revoke(&hash(&e, 3));
    let evs = e.events().all();
    let xe = evs.events();
    assert_eq!(xe.len(), 1);
    assert!(std::format!("{:?}", xe[0]).contains("revoked"));
}

/// Revocations live in `persistent` storage (never `temporary`) and get a long TTL (AGENTS 3.3).
#[test]
fn revocation_is_persistent_with_extended_ttl() {
    let (e, _, id, c) = setup();
    let h = hash(&e, 4);
    c.revoke(&h);
    e.as_contract(&id, || {
        let k = Key::Revoked(h.clone());
        assert!(e.storage().persistent().has(&k));
        assert!(!e.storage().temporary().has(&k));
        assert!(e.storage().persistent().get_ttl(&k) >= EXT);
    });
}
