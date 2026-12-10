//! T-04: the alternate-rule bypass (PLAN 4.3). A policy only protects the rule it is attached
//! to; the signer picks the rule per context. An account-level pin closes the bypass.
extern crate std;

use crate::test::*;
use crate::*;
use ancla_code_pin_policy::{CodePinParams, CodePinPolicy, CodePinPolicyClient};
use soroban_sdk::{testutils::Address as _, Bytes, InvokeError};
use stellar_accounts::smart_account::ContextRuleType;

struct B {
    s: S,
    agent: Address,
    policy: CodePinPolicyClient<'static>,
}

/// Rule 1: CallContract(jar) + agent + code_pin policy (pinned to v1).
/// Rule 2: Default + same agent, NO policy ("agent-any").
fn setup_bypass() -> B {
    let s = setup();
    let agent = Address::generate(&s.env);
    let policy_id = s.env.register(CodePinPolicy, ());
    let policy = CodePinPolicyClient::new(&s.env, &policy_id);
    let signers = Vec::from_array(&s.env, [Signer::Delegated(agent.clone())]);
    let params = CodePinParams {
        target: s.jar.clone(),
        pinned: s.v1.clone(),
        registry: s.registry.address.clone(),
        trusted_publisher: None,
    };
    let policies = Map::<Address, Val>::from_array(&s.env, [(policy_id, params.into_val(&s.env))]);
    let r1 = s.acct_client.add_context_rule(
        &ContextRuleType::CallContract(s.jar.clone()),
        &String::from_str(&s.env, "agent"),
        &None,
        &signers,
        &policies,
    );
    let r2 = s.acct_client.add_context_rule(
        &ContextRuleType::Default,
        &String::from_str(&s.env, "agent-any"),
        &None,
        &signers,
        &Map::new(&s.env),
    );
    assert_eq!((r1.id, r2.id), (1, 2));
    B { s, agent, policy }
}

/// Authorizes `withdraw` on the jar as the agent through the chosen rule.
fn as_agent(b: &B, rule: u32) -> Result<(), Result<soroban_sdk::Error, InvokeError>> {
    let e = &b.s.env;
    let mut signers = Map::new(e);
    signers.set(Signer::Delegated(b.agent.clone()), Bytes::new(e));
    let payload = AuthPayload {
        signers,
        context_rule_ids: Vec::from_array(e, [rule]),
    };
    e.try_invoke_contract_check_auth::<soroban_sdk::Error>(
        &b.s.acct,
        &BytesN::from_array(e, &[7; 32]),
        payload.into_val(e),
        &Vec::from_array(e, [ctx(&b.s.jar, "withdraw", e)]),
    )
}

fn contract_err(code: u32) -> Result<(), Result<soroban_sdk::Error, InvokeError>> {
    Err(Ok(soroban_sdk::Error::from_contract_error(code)))
}

#[test]
fn agent_rule_with_policy_passes_while_code_matches() {
    let b = setup_bypass();
    assert_eq!(as_agent(&b, 1), Ok(()));
}

#[test]
fn policy_alone_is_bypassed_by_an_alternate_rule_without_account_pin() {
    let b = setup_bypass();
    // Mainspring flips to v2; the user re-pins the policy to v2; then v2 is revoked.
    flip(&b.s);
    b.policy.repin(&b.s.acct, &1, &b.s.v2);
    b.s.registry.propose_revoke(&b.s.admin, &b.s.v2);
    // Rule 1 (with the policy): blocked, CodePinError::Revoked = 4.
    assert_eq!(as_agent(&b, 1), contract_err(4));
    // Control (documents the limit): the same agent through rule 2 sails through. BYPASS.
    assert_eq!(as_agent(&b, 2), Ok(()));
}

#[test]
fn account_level_pin_closes_the_bypass_with_102() {
    let b = setup_bypass();
    flip(&b.s);
    b.policy.repin(&b.s.acct, &1, &b.s.v2);
    b.s.registry.propose_revoke(&b.s.admin, &b.s.v2);
    assert_eq!(as_agent(&b, 2), Ok(())); // bypass still open
    b.s.acct_client.set_account_pin(&b.s.jar, &b.s.v2);
    // PinError::AcctRevoked = 102, whichever rule the signer selects.
    assert_eq!(as_agent(&b, 2), contract_err(102));
    assert_eq!(as_agent(&b, 1), contract_err(102));
}
