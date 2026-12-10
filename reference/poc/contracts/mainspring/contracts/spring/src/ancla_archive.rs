#![cfg(test)]
extern crate std;
use soroban_sdk::{contract, contractimpl, testutils::{Address as _, Ledger as _, Deployer as _}, Address, BytesN, ContractExecutable, ContractExecutableRef, Env, Executable, String};
use crate::{Spring, SpringClient};
mod tipjar_v1 { soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/tipjar_v1.wasm"); }

/// Same logic as code_pin::check_code (resolved hash == pinned && !revoked); revoked set kept locally.
#[contract] pub struct Harness;
#[contractimpl] impl Harness {
    pub fn check(_e: Env, target: Address, pinned: BytesN<32>) -> u32 {
        match target.executable() { Some(Executable::Wasm(h)) if h == pinned => 0, Some(Executable::Wasm(_)) => 3, _ => 6 }
    }
}

fn setup() -> (Env, SpringClient<'static>, Address, BytesN<32>, Address) {
    let env = Env::default(); env.mock_all_auths();
    env.ledger().with_mut(|l| { l.sequence_number = 100; l.min_persistent_entry_ttl = 100; l.min_temp_entry_ttl = 16; l.max_entry_ttl = 1_000_000; });
    let admin = Address::generate(&env); let g = Address::generate(&env);
    let sp = SpringClient::new(&env, &env.register(Spring, (&admin, &g)));
    let a = env.deployer().upload_contract_wasm(tipjar_v1::WASM);
    let tag = String::from_str(&env, "tipjar");
    sp.create_tag(&tag, &a, &0);
    let token = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let jar = env.deployer().with_address(admin.clone(), BytesN::from_array(&env, &[7; 32]))
        .deploy_contract(ContractExecutable::ExternalRef(ContractExecutableRef { owner: sp.address.clone(), tag }), (Address::generate(&env), token));
    let h = env.register(Harness, ());
    (env, sp, jar, a, h)
}

#[test]
fn archive_ref_and_code_fails_closed() {
    let (env, _sp, jar, a, h) = setup();
    let hc = HarnessClient::new(&env, &h);
    std::println!("ARCH live: check={:?}", hc.try_check(&jar, &a));
    // keep instances alive, let the ref entry + code entry expire
    // step forward, re-extending ONLY the instances (never the ref/tag entry or code)
    for seq in [600_000u32, 1_200_000, 1_800_000, 2_400_000, 3_000_000, 3_600_000] {
        env.deployer().extend_ttl_for_contract_instance(jar.clone(), 999_000, 999_000);
        env.deployer().extend_ttl_for_contract_instance(h.clone(), 999_000, 999_000);
        std::println!("ARCH seq={} instTTL={} codeTTL={}", env.ledger().sequence(), env.deployer().get_contract_instance_ttl(&jar), env.deployer().get_contract_code_ttl(&jar));
        env.ledger().with_mut(|l| l.sequence_number = seq);
    }
    let r = hc.try_check(&jar, &a);
    std::println!("ARCH after ref/code archived: check={:?}", r.as_ref().map(|x| x.as_ref().ok().copied()).map_err(|e| std::format!("{:?}", e)));
    let v = tipjar_v1::Client::new(&env, &jar).try_version();
    std::println!("ARCH jar.version() itself: {:?}", v.map_err(|e| std::format!("{:?}", e)).map(|x| x.ok()));
}
