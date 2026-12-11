//! Revocation registry v1 for Ancla (T-10, PLAN 4.8): asymmetric governance.
//!
//! * `self_revoke(publisher, hash)`: a publisher revokes a hash FOR THEMSELVES only. The record is
//!   `RevokedBy(publisher, hash)`, so nobody can grief another publisher's hash; accounts consult it
//!   through `is_revoked_by(publisher, hash)` for the publisher they chose to trust.
//! * `suspend(member, hash, until_ledger)`: ANY ONE of the N members can suspend a hash, for at
//!   most `max_suspend_ledgers` ledgers. `is_revoked(hash)` is true while the suspension is active.
//!   A suspension cannot be extended while active, but the same member CAN suspend the same hash again
//!   once it expired (recurring suspension power; T-12 finding, pending decision by Esteban). The only
//!   guarantee is the maximum duration of EACH suspension.
//! * `propose_revoke` / `approve_revoke`: permanent, append-only revocation once M of N members
//!   approved. There is no un-revoke.
//! * `is_revoked(hash)` (the function accounts and policies already call) = permanently revoked OR
//!   currently suspended.
//!
//! Everything lives in `persistent` (never `temporary`) with `extend_ttl`; members/threshold are
//! `instance` and its TTL is extended on every state-changing call.
#![no_std]
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    BytesN, Env, Vec,
};

#[contracttype]
enum Key {
    Members,
    Threshold,
    MaxSuspend,
    /// Permanent, global revocation (M-of-N).
    Revoked(BytesN<32>),
    /// Active-until ledger of a suspension (inclusive).
    Suspended(BytesN<32>),
    /// Revocation made by one publisher, for that publisher only.
    RevokedBy(Address, BytesN<32>),
    /// Pending M-of-N revocation: members that approved so far.
    Proposal(BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum RegistryError {
    NotMember = 201,
    /// `until_ledger` is not in the future or exceeds the maximum suspension length.
    BadSuspension = 202,
    AlreadySuspended = 203,
    AlreadyRevoked = 204,
    AlreadyApproved = 205,
    NoProposal = 206,
    /// Constructor: empty/duplicate members, threshold not in 1..=N, or zero max suspension.
    BadConfig = 207,
}

/// Permanent revocation (v0 event shape kept: topic `revoked`, `wasm_hash` as data).
#[contractevent(topics = ["revoked"])]
pub struct Revoked {
    pub wasm_hash: BytesN<32>,
}

#[contractevent(topics = ["suspended"])]
pub struct Suspended {
    #[topic]
    pub wasm_hash: BytesN<32>,
    pub member: Address,
    pub until_ledger: u32,
}

#[contractevent(topics = ["self_revoked"])]
pub struct SelfRevoked {
    #[topic]
    pub publisher: Address,
    pub wasm_hash: BytesN<32>,
}

#[contractevent(topics = ["revoke_approved"])]
pub struct RevokeApproved {
    #[topic]
    pub wasm_hash: BytesN<32>,
    pub member: Address,
    pub approvals: u32,
}

const EXT: u32 = 3_000_000;

fn bump_instance(e: &Env) {
    e.storage().instance().extend_ttl(EXT, EXT);
}

fn members(e: &Env) -> Vec<Address> {
    e.storage().instance().get(&Key::Members).unwrap()
}

fn require_member(e: &Env, who: &Address) {
    who.require_auth();
    if !members(e).contains(who) {
        panic_with_error!(e, RegistryError::NotMember)
    }
}

fn permanently_revoked(e: &Env, h: &BytesN<32>) -> bool {
    e.storage().persistent().has(&Key::Revoked(h.clone()))
}

fn suspension_active(e: &Env, h: &BytesN<32>) -> bool {
    match e
        .storage()
        .persistent()
        .get::<_, u32>(&Key::Suspended(h.clone()))
    {
        Some(until) => e.ledger().sequence() <= until,
        None => false,
    }
}

/// Shared by `propose_revoke` (must create) and `approve_revoke` (must exist).
fn add_approval(e: &Env, member: &Address, h: &BytesN<32>, must_exist: bool) {
    require_member(e, member);
    if permanently_revoked(e, h) {
        panic_with_error!(e, RegistryError::AlreadyRevoked)
    }
    let key = Key::Proposal(h.clone());
    let existing: Option<Vec<Address>> = e.storage().persistent().get(&key);
    if must_exist && existing.is_none() {
        panic_with_error!(e, RegistryError::NoProposal)
    }
    let mut approvals = existing.unwrap_or(Vec::new(e));
    if approvals.contains(member) {
        panic_with_error!(e, RegistryError::AlreadyApproved)
    }
    approvals.push_back(member.clone());
    RevokeApproved {
        wasm_hash: h.clone(),
        member: member.clone(),
        approvals: approvals.len(),
    }
    .publish(e);
    let threshold: u32 = e.storage().instance().get(&Key::Threshold).unwrap();
    if approvals.len() >= threshold {
        let rk = Key::Revoked(h.clone());
        e.storage().persistent().set(&rk, &true);
        e.storage().persistent().extend_ttl(&rk, EXT, EXT);
        e.storage().persistent().remove(&key);
        Revoked {
            wasm_hash: h.clone(),
        }
        .publish(e);
    } else {
        e.storage().persistent().set(&key, &approvals);
        e.storage().persistent().extend_ttl(&key, EXT, EXT);
    }
    bump_instance(e);
}

#[contract]
pub struct RevocationRegistry;

#[contractimpl]
impl RevocationRegistry {
    /// `members`: the N council members (fixed). `threshold`: M, in 1..=N, for permanent
    /// revocation. `max_suspend_ledgers`: longest allowed suspension.
    pub fn __constructor(e: Env, members: Vec<Address>, threshold: u32, max_suspend_ledgers: u32) {
        let n = members.len();
        if n == 0 || threshold == 0 || threshold > n || max_suspend_ledgers == 0 {
            panic_with_error!(&e, RegistryError::BadConfig)
        }
        for (i, m) in members.iter().enumerate() {
            for j in 0..i {
                if members.get_unchecked(j as u32) == m {
                    panic_with_error!(&e, RegistryError::BadConfig)
                }
            }
        }
        e.storage().instance().set(&Key::Members, &members);
        e.storage().instance().set(&Key::Threshold, &threshold);
        e.storage()
            .instance()
            .set(&Key::MaxSuspend, &max_suspend_ledgers);
        bump_instance(&e);
    }

    /// 1-of-N. Suspends `wasm_hash` through ledger `until_ledger` (inclusive). Cannot be called
    /// while a suspension is still active (no extension), nor on a permanently revoked hash.
    pub fn suspend(e: Env, member: Address, wasm_hash: BytesN<32>, until_ledger: u32) {
        require_member(&e, &member);
        if permanently_revoked(&e, &wasm_hash) {
            panic_with_error!(&e, RegistryError::AlreadyRevoked)
        }
        let now = e.ledger().sequence();
        let max: u32 = e.storage().instance().get(&Key::MaxSuspend).unwrap();
        if until_ledger <= now || until_ledger - now > max {
            panic_with_error!(&e, RegistryError::BadSuspension)
        }
        if suspension_active(&e, &wasm_hash) {
            panic_with_error!(&e, RegistryError::AlreadySuspended)
        }
        let k = Key::Suspended(wasm_hash.clone());
        e.storage().persistent().set(&k, &until_ledger);
        e.storage().persistent().extend_ttl(&k, EXT, EXT);
        bump_instance(&e);
        Suspended {
            wasm_hash,
            member,
            until_ledger,
        }
        .publish(&e);
    }

    /// Opens a permanent-revocation proposal with the caller's approval. Revokes at once when M = 1.
    pub fn propose_revoke(e: Env, member: Address, wasm_hash: BytesN<32>) {
        add_approval(&e, &member, &wasm_hash, false);
    }

    /// Adds the caller's approval to an open proposal; at M approvals the hash is revoked forever.
    pub fn approve_revoke(e: Env, member: Address, wasm_hash: BytesN<32>) {
        add_approval(&e, &member, &wasm_hash, true);
    }

    /// A publisher revokes a hash for themselves only. Idempotent. Does not touch `is_revoked`.
    pub fn self_revoke(e: Env, publisher: Address, wasm_hash: BytesN<32>) {
        publisher.require_auth();
        let k = Key::RevokedBy(publisher.clone(), wasm_hash.clone());
        e.storage().persistent().set(&k, &true);
        e.storage().persistent().extend_ttl(&k, EXT, EXT);
        bump_instance(&e);
        SelfRevoked {
            publisher,
            wasm_hash,
        }
        .publish(&e);
    }

    /// Permanently revoked OR currently suspended. This is what accounts and policies call.
    pub fn is_revoked(e: Env, wasm_hash: BytesN<32>) -> bool {
        permanently_revoked(&e, &wasm_hash) || suspension_active(&e, &wasm_hash)
    }

    /// Whether `publisher` revoked `wasm_hash` for themselves.
    pub fn is_revoked_by(e: Env, publisher: Address, wasm_hash: BytesN<32>) -> bool {
        e.storage()
            .persistent()
            .has(&Key::RevokedBy(publisher, wasm_hash))
    }

    pub fn is_permanently_revoked(e: Env, wasm_hash: BytesN<32>) -> bool {
        permanently_revoked(&e, &wasm_hash)
    }

    /// Last ledger (inclusive) of the stored suspension, if any (may already be in the past).
    pub fn suspended_until(e: Env, wasm_hash: BytesN<32>) -> Option<u32> {
        e.storage().persistent().get(&Key::Suspended(wasm_hash))
    }

    /// Members that approved the open revocation proposal for `wasm_hash`.
    pub fn revoke_approvals(e: Env, wasm_hash: BytesN<32>) -> Vec<Address> {
        e.storage()
            .persistent()
            .get(&Key::Proposal(wasm_hash))
            .unwrap_or(Vec::new(&e))
    }

    pub fn members(e: Env) -> Vec<Address> {
        members(&e)
    }

    pub fn threshold(e: Env) -> u32 {
        e.storage().instance().get(&Key::Threshold).unwrap()
    }

    pub fn max_suspend_ledgers(e: Env) -> u32 {
        e.storage().instance().get(&Key::MaxSuspend).unwrap()
    }
}

#[cfg(test)]
mod test;
