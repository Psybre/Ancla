//! T-07: `valid_until` on the agent rule. The rule is usable up to and including its
//! `valid_until` ledger and stops authorizing afterwards. The error observed at use time is
//! printed and asserted below (AGENTS T-07: document it, do not assume it).
extern crate std;

use crate::test::*;
use crate::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger as _},
    Bytes, InvokeError,
};
use stellar_accounts::smart_account::ContextRuleType;

type R = Result<(), Result<soroban_sdk::Error, InvokeError>>;

/// Adds rule 1 (Default, delegated agent, no policy) valid for `ledgers` more ledgers
/// (`None` = no `valid_until`). Returns the account setup, the agent and the rule's last ledger.
fn setup_agent_rule(ledgers: Option<u32>) -> (S, Address, Option<u32>) {
    let s = setup();
    let valid_until = ledgers.map(|n| seq(&s) + n);
    let agent = Address::generate(&s.env);
    s.acct_client.add_context_rule(
        &ContextRuleType::Default,
        &String::from_str(&s.env, "agent"),
        &valid_until,
        &Vec::from_array(&s.env, [Signer::Delegated(agent.clone())]),
        &Map::new(&s.env),
    );
    (s, agent, valid_until)
}

fn as_agent(s: &S, agent: &Address) -> R {
    let e = &s.env;
    let mut signers = Map::new(e);
    signers.set(Signer::Delegated(agent.clone()), Bytes::new(e));
    let payload = AuthPayload {
        signers,
        context_rule_ids: Vec::from_array(e, [1u32]),
    };
    e.try_invoke_contract_check_auth::<soroban_sdk::Error>(
        &s.acct,
        &BytesN::from_array(e, &[7; 32]),
        payload.into_val(e),
        &Vec::from_array(e, [ctx(&s.jar, "withdraw", e)]),
    )
}

fn seq(s: &S) -> u32 {
    s.env.ledger().sequence()
}

fn set_seq(s: &S, n: u32) {
    s.env.ledger().with_mut(|l| l.sequence_number = n);
}

#[test]
fn rule_without_valid_until_never_expires() {
    let (s, agent, _) = setup_agent_rule(None);
    set_seq(&s, seq(&s) + 1_000_000);
    assert_eq!(as_agent(&s, &agent), Ok(()));
}

#[test]
fn rule_is_usable_until_its_last_ledger_and_not_after() {
    let (s, agent, until) = setup_agent_rule(Some(10));
    let until = until.unwrap();
    assert_eq!(as_agent(&s, &agent), Ok(()), "before expiry");
    set_seq(&s, until);
    assert_eq!(
        as_agent(&s, &agent),
        Ok(()),
        "on the valid_until ledger itself"
    );
    set_seq(&s, until + 1);
    // Observed: an expired rule is no longer matched, so the context cannot be validated:
    // OZ SmartAccountError::UnvalidatedContext = 3002 (NOT PastValidUntil, which is creation-only).
    assert_eq!(
        as_agent(&s, &agent),
        Err(Ok(soroban_sdk::Error::from_contract_error(3002)))
    );
}

/// The owner's Default rule (no `valid_until`) keeps working after the agent rule expired.
#[test]
fn expired_agent_rule_does_not_affect_the_owner_rule() {
    let (s, agent, until) = setup_agent_rule(Some(5));
    set_seq(&s, until.unwrap() + 1);
    assert!(as_agent(&s, &agent).is_err());
    assert_eq!(check(&s, &[ctx(&s.jar, "withdraw", &s.env)]), Ok(()));
}

/// Creating a rule whose `valid_until` is already in the past is refused at creation time
/// (OZ `PastValidUntil`), which is a different path from the use-time expiry above.
#[test]
fn creating_a_rule_already_expired_is_refused() {
    let s = setup();
    set_seq(&s, 100);
    let r = s.acct_client.try_add_context_rule(
        &ContextRuleType::Default,
        &String::from_str(&s.env, "late"),
        &Some(50u32),
        &Vec::from_array(&s.env, [Signer::Delegated(Address::generate(&s.env))]),
        &Map::new(&s.env),
    );
    // OZ SmartAccountError::PastValidUntil = 3005, raised only when the rule is created.
    assert_eq!(r, Err(Ok(soroban_sdk::Error::from_contract_error(3005))));
}
