#![cfg(test)]
extern crate std;
use soroban_sdk::{
    contract, contractimpl, testutils::{Address as _, Ledger as _, Events as _},
    Address, BytesN, ContractExecutable, ContractExecutableRef, Env, Executable, String, xdr,
};
use crate::{Spring, SpringClient};

mod tipjar_v1 { soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/tipjar_v1.wasm"); }
mod tipjar_v2 { soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/tipjar_v2.wasm"); }

#[contract]
pub struct Driver;
#[contractimpl]
impl Driver {
    /// call instance, flip tag, call instance again - all in ONE invocation
    pub fn with_prior(env: Env, jar: Address, spring: Address, tag: String) -> (u32, u32) {
        let j = tipjar_v1::Client::new(&env, &jar);
        let a = j.version();
        SpringClient::new(&env, &spring).execute(&tag);
        let b = j.version();
        (a, b)
    }
    pub fn without_prior(env: Env, jar: Address, spring: Address, tag: String) -> u32 {
        SpringClient::new(&env, &spring).execute(&tag);
        tipjar_v1::Client::new(&env, &jar).version()
    }
    /// flip tag then abort -> whole tx must revert
    pub fn flip_then_panic(env: Env, spring: Address, tag: String) {
        SpringClient::new(&env, &spring).execute(&tag);
        panic!("invariant failed");
    }
}

#[contract]
pub struct Guard;
#[contractimpl]
impl Guard {
    pub fn execute_checked(env: Env, target: Address, expected: BytesN<32>) -> u32 {
        match target.executable() {
            Some(Executable::Wasm(h)) if h == expected => {}
            _ => panic!("wasm mismatch"),
        }
        tipjar_v1::Client::new(&env, &target).version()
    }
}

struct S { env: Env, spring: SpringClient<'static>, admin: Address, tag: String, v1: BytesN<32>, v2: BytesN<32> }
fn setup() -> S {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| l.timestamp = 1_000_000);
    let admin = Address::generate(&env);
    let guardian = Address::generate(&env);
    let id = env.register(Spring, (&admin, &guardian));
    let spring = SpringClient::new(&env, &id);
    let v1 = env.deployer().upload_contract_wasm(tipjar_v1::WASM);
    let v2 = env.deployer().upload_contract_wasm(tipjar_v2::WASM);
    let tag = String::from_str(&env, "tipjar");
    spring.create_tag(&tag, &v1, &10);
    S { env, spring, admin, tag, v1, v2 }
}
fn jar(s: &S, salt: u8) -> Address {
    let owner = Address::generate(&s.env);
    let token = s.env.register_stellar_asset_contract_v2(Address::generate(&s.env)).address();
    s.env.deployer().with_address(s.admin.clone(), BytesN::from_array(&s.env, &[salt; 32]))
        .deploy_contract(ContractExecutable::ExternalRef(ContractExecutableRef { owner: s.spring.address.clone(), tag: s.tag.clone() }), (owner, token))
}
fn queue_v2(s: &S) { s.spring.propose(&s.tag, &s.v2); s.env.ledger().with_mut(|l| l.timestamp += 11); }

#[test]
fn p1_same_invocation_with_prior_call() {
    let s = setup(); let j = jar(&s, 1); queue_v2(&s);
    let d = s.env.register(Driver, ());
    let (a, b) = DriverClient::new(&s.env, &d).with_prior(&j, &s.spring.address, &s.tag);
    std::println!("PROBE with_prior: before={a} after={b}");
}
#[test]
fn p2_same_invocation_without_prior_call() {
    let s = setup(); let j = jar(&s, 1); queue_v2(&s);
    let d = s.env.register(Driver, ());
    let b = DriverClient::new(&s.env, &d).without_prior(&j, &s.spring.address, &s.tag);
    std::println!("PROBE without_prior: after={b}");
}
#[test]
fn p3_abort_reverts_tag() {
    let s = setup(); let j = jar(&s, 1); queue_v2(&s);
    let d = s.env.register(Driver, ());
    let r = DriverClient::new(&s.env, &d).try_flip_then_panic(&s.spring.address, &s.tag);
    std::println!("PROBE abort: call_err={} exec_after={:?} version={}", r.is_err(), j.executable(), tipjar_v1::Client::new(&s.env,&j).version());
}
#[test]
fn p4_mainspring_allows_downgrade_proposal() {
    let s = setup(); queue_v2(&s); s.spring.execute(&s.tag);
    let r = s.spring.try_propose(&s.tag, &s.v1);
    std::println!("PROBE downgrade propose(v1) after v2 ok={}", r.is_ok());
}
#[test]
fn p5_events_on_tag_flip_vs_pin() {
    let s = setup(); let j = jar(&s, 1); queue_v2(&s);
    s.spring.execute(&s.tag);
    let ev = s.env.events().all();
    let xe = ev.events();
    let sys = xe.iter().filter(|e| matches!(e.type_, xdr::ContractEventType::System)).count();
    std::println!("PROBE tag-flip: total_events={} system_events={}", xe.len(), sys);
    tipjar_v1::Client::new(&s.env, &j).pin();
    let ev2 = s.env.events().all();
    let xe2 = ev2.events();
    let sys2 = xe2.iter().filter(|e| matches!(e.type_, xdr::ContractEventType::System)).count();
    std::println!("PROBE pin: total_events={} system_events={}", xe2.len(), sys2);
}
#[test]
fn p6_guard_rejects_after_flip() {
    let s = setup(); let j = jar(&s, 1);
    let g = s.env.register(Guard, ());
    let gc = GuardClient::new(&s.env, &g);
    std::println!("PROBE guard pre-flip v1 ok={} exec={:?}", gc.try_execute_checked(&j, &s.v1).is_ok(), j.executable());
    queue_v2(&s); s.spring.execute(&s.tag);
    std::println!("PROBE guard post-flip expected v1 ok={} exec_is_v2={}", gc.try_execute_checked(&j, &s.v1).is_ok(), j.executable()==Some(Executable::Wasm(s.v2.clone())));
}
#[test]
fn p7_costs() {
    let s = setup(); let j = jar(&s, 1); queue_v2(&s);
    let d = s.env.register(Driver, ());
    s.env.cost_estimate().budget().reset_default();
    let _ = DriverClient::new(&s.env, &d).with_prior(&j, &s.spring.address, &s.tag);
    std::println!("PROBE cost with_prior cpu={} mem={}", s.env.cost_estimate().budget().cpu_instruction_cost(), s.env.cost_estimate().budget().memory_bytes_cost());
    let g = s.env.register(Guard, ());
    s.env.cost_estimate().budget().reset_default();
    let _ = GuardClient::new(&s.env, &g).execute_checked(&j, &s.v2);
    std::println!("PROBE cost guard cpu={} mem={}", s.env.cost_estimate().budget().cpu_instruction_cost(), s.env.cost_estimate().budget().memory_bytes_cost());
}
