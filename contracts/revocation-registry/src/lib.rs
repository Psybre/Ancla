//! Append-only registry of revoked Wasm hashes (Ancla day-1 probe).
#![no_std]
use soroban_sdk::{contract, contractevent, contractimpl, contracttype, Address, BytesN, Env};

#[contracttype]
enum Key {
    Admin,
    Revoked(BytesN<32>),
}

#[contractevent(topics = ["revoked"])]
pub struct Revoked {
    pub wasm_hash: BytesN<32>,
}

const EXT: u32 = 3_000_000;

#[contract]
pub struct RevocationRegistry;

#[contractimpl]
impl RevocationRegistry {
    pub fn __constructor(e: Env, admin: Address) {
        e.storage().instance().set(&Key::Admin, &admin);
    }
    /// Append-only: there is no unrevoke.
    pub fn revoke(e: Env, wasm_hash: BytesN<32>) {
        let admin: Address = e.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        let k = Key::Revoked(wasm_hash.clone());
        e.storage().persistent().set(&k, &true);
        e.storage().persistent().extend_ttl(&k, EXT, EXT);
        Revoked { wasm_hash }.publish(&e);
    }
    pub fn is_revoked(e: Env, wasm_hash: BytesN<32>) -> bool {
        e.storage().persistent().has(&Key::Revoked(wasm_hash))
    }
}

#[cfg(test)]
mod test;
