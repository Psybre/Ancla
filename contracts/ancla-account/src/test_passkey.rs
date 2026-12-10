//! T-05: the account authenticated by a WebAuthn (passkey) signer through the OZ WebAuthn verifier,
//! combined with Ancla's pin checks. The passkey is emulated in software with p256: the
//! authenticatorData / clientDataJSON are built by hand exactly as a browser would.
//!
//! Facts confirmed from OZ stellar-contracts@1f88887 (`smart_account/storage.rs`,
//! `verifiers/webauthn.rs`):
//! (a) the verifier receives `sha256(XDR(AuthDigestPreimage{account, signature_payload,
//!     context_rule_ids}))` (32 bytes), NOT the raw host payload;
//! (b) `clientDataJSON.challenge` must be the base64url (no padding, 43 chars) of those 32 bytes;
//! (c) low-S: see `high_s_signature_behaviour` below (observed, not assumed).
//! The signature is over `sha256(authenticatorData || sha256(clientDataJSON))`, raw `r||s` (64 B).
extern crate std;

use crate::test::*;
use crate::*;
use ancla_webauthn_verifier::WebauthnVerifierContract;
use p256::{
    ecdsa::{signature::hazmat::PrehashSigner, Signature, SigningKey},
    SecretKey,
};
use soroban_sdk::{xdr::ToXdr, Bytes, InvokeError};
use stellar_accounts::{
    smart_account::{AuthDigestPreimage, ContextRuleType},
    verifiers::{
        utils::base64_url_encode,
        webauthn::{WebAuthnSigData, AUTH_DATA_FLAGS_UP, AUTH_DATA_FLAGS_UV},
    },
};

const RULE: u32 = 1;
const PAYLOAD: [u8; 32] = [7; 32];

#[derive(Clone)]
struct Opts {
    flags: u8,
    /// Override the challenge placed in clientDataJSON (default: the correct one).
    challenge: Option<std::string::String>,
    /// Re-sign with the "other" S (n - s) to get a high-S signature.
    high_s: bool,
    /// Sign with a different private key than the registered one.
    wrong_key: bool,
    /// Flip one bit of the signature after signing.
    tamper_sig: bool,
}

impl Default for Opts {
    fn default() -> Self {
        Opts {
            flags: AUTH_DATA_FLAGS_UP | AUTH_DATA_FLAGS_UV,
            challenge: None,
            high_s: false,
            wrong_key: false,
            tamper_sig: false,
        }
    }
}

fn signing_key(seed: u8) -> SigningKey {
    let sk = SecretKey::from_slice(&[seed; 32]).unwrap();
    SigningKey::from(&sk)
}

fn pubkey65(k: &SigningKey) -> [u8; 65] {
    let mut out = [0u8; 65];
    out.copy_from_slice(k.verifying_key().to_encoded_point(false).as_bytes());
    out
}

fn key_data(e: &Env) -> Bytes {
    let mut kd = Bytes::from_array(e, &pubkey65(&signing_key(5)));
    kd.extend_from_slice(b"credential-id-1");
    kd
}

/// Account + verifier + a Default rule (id 1) whose only signer is the passkey.
fn setup_passkey() -> (S, Address) {
    let s = setup();
    let verifier = s.env.register(WebauthnVerifierContract, ());
    let signer = Signer::External(verifier.clone(), key_data(&s.env));
    s.acct_client.add_context_rule(
        &ContextRuleType::Default,
        &String::from_str(&s.env, "passkey"),
        &None,
        &Vec::from_array(&s.env, [signer]),
        &Map::new(&s.env),
    );
    (s, verifier)
}

/// The 32 bytes the verifier receives as `signature_payload` (fact (a)).
fn digest(s: &S, ids: &Vec<u32>) -> BytesN<32> {
    AuthDigestPreimage {
        account: s.acct.clone(),
        signature_payload: BytesN::from_array(&s.env, &PAYLOAD),
        context_rule_ids: ids.clone(),
    }
    .digest(&s.env)
}

/// Builds the assertion a browser would return for `digest` and the AuthPayload for the account.
fn auth_payload(s: &S, verifier: &Address, ids: &Vec<u32>, o: &Opts) -> AuthPayload {
    let e = &s.env;
    let d = digest(s, ids).to_array();
    let mut chall = [0u8; 43];
    base64_url_encode(&mut chall, &d);
    let challenge = o
        .challenge
        .clone()
        .unwrap_or_else(|| std::string::String::from_utf8(chall.to_vec()).unwrap());
    let client_json = std::format!(
        r#"{{"type":"webauthn.get","challenge":"{challenge}","origin":"https://ancla.test","crossOrigin":false}}"#
    );
    let client_data = Bytes::from_slice(e, client_json.as_bytes());
    let mut auth = [0u8; 37]; // rpIdHash(32) || flags(1) || counter(4)
    auth[32] = o.flags;
    let authenticator_data = Bytes::from_array(e, &auth);

    let mut msg = authenticator_data.clone();
    msg.extend_from_array(&e.crypto().sha256(&client_data).to_array());
    let to_sign = e.crypto().sha256(&msg).to_array();

    let key = signing_key(if o.wrong_key { 6 } else { 5 });
    let sig: Signature = key.sign_prehash(&to_sign).unwrap();
    let low = sig.normalize_s().unwrap_or(sig);
    let sig = if o.high_s {
        let (r, s_) = low.split_scalars();
        Signature::from_scalars(r, -*s_).unwrap()
    } else {
        low
    };
    let mut raw = [0u8; 64];
    raw.copy_from_slice(&sig.to_bytes());
    if o.tamper_sig {
        raw[10] ^= 1;
    }
    let sig_data = WebAuthnSigData {
        signature: BytesN::from_array(e, &raw),
        authenticator_data,
        client_data,
    }
    .to_xdr(e);

    let signer = Signer::External(verifier.clone(), key_data(e));
    let mut signers = Map::new(e);
    signers.set(signer, sig_data);
    AuthPayload {
        signers,
        context_rule_ids: ids.clone(),
    }
}

type R = Result<(), Result<soroban_sdk::Error, InvokeError>>;

fn run(s: &S, verifier: &Address, o: &Opts) -> R {
    let e = &s.env;
    let ids = Vec::from_array(e, [RULE]);
    let payload = auth_payload(s, verifier, &ids, o);
    e.try_invoke_contract_check_auth::<soroban_sdk::Error>(
        &s.acct,
        &BytesN::from_array(e, &PAYLOAD),
        payload.into_val(e),
        &Vec::from_array(e, [ctx(&s.jar, "withdraw", e)]),
    )
}

fn contract_err(code: u32) -> R {
    Err(Ok(soroban_sdk::Error::from_contract_error(code)))
}

#[test]
fn passkey_signature_authorizes() {
    let (s, v) = setup_passkey();
    assert_eq!(run(&s, &v, &Opts::default()), Ok(()));
}

#[test]
fn passkey_plus_ancla_pin_passes_then_blocks_after_code_change() {
    let (s, v) = setup_passkey();
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    assert_eq!(run(&s, &v, &Opts::default()), Ok(()));
    flip(&s);
    // A perfectly valid passkey signature is still refused: AcctCodeChanged = 101.
    assert_eq!(run(&s, &v, &Opts::default()), contract_err(101));
}

// ---------- negative tests ----------

#[test]
fn wrong_challenge_is_rejected_3114() {
    let (s, v) = setup_passkey();
    // challenge of a different digest (e.g. the raw host payload instead of the preimage digest)
    let mut other = [0u8; 43];
    base64_url_encode(&mut other, &PAYLOAD);
    let o = Opts {
        challenge: Some(std::string::String::from_utf8(other.to_vec()).unwrap()),
        ..Opts::default()
    };
    assert_eq!(run(&s, &v, &o), contract_err(3114)); // WebAuthnError::ChallengeInvalid
}

#[test]
fn raw_host_payload_is_not_the_challenge() {
    // Documents fact (a): signing the host payload directly does NOT work; the preimage digest is needed.
    let (s, _v) = setup_passkey();
    let ids = Vec::from_array(&s.env, [RULE]);
    assert_ne!(digest(&s, &ids).to_array(), PAYLOAD);
}

#[test]
fn tampered_signature_is_rejected() {
    let (s, v) = setup_passkey();
    let o = Opts {
        tamper_sig: true,
        ..Opts::default()
    };
    assert!(run(&s, &v, &o).is_err());
}

#[test]
fn signature_from_a_different_key_is_rejected() {
    let (s, v) = setup_passkey();
    let o = Opts {
        wrong_key: true,
        ..Opts::default()
    };
    assert!(run(&s, &v, &o).is_err());
}

#[test]
fn user_verification_flag_is_required_3117() {
    let (s, v) = setup_passkey();
    let o = Opts {
        flags: AUTH_DATA_FLAGS_UP,
        ..Opts::default()
    };
    assert_eq!(run(&s, &v, &o), contract_err(3117)); // VerifiedBitNotSet
}

#[test]
fn user_presence_flag_is_required_3116() {
    let (s, v) = setup_passkey();
    let o = Opts {
        flags: AUTH_DATA_FLAGS_UV,
        ..Opts::default()
    };
    assert_eq!(run(&s, &v, &o), contract_err(3116)); // PresentBitNotSet
}

/// Fact (c), observed: does the Soroban host accept a high-S ECDSA signature?
#[test]
fn high_s_signature_behaviour() {
    let (s, v) = setup_passkey();
    let o = Opts {
        high_s: true,
        ..Opts::default()
    };
    let r = run(&s, &v, &o);
    std::println!("OBSERVED high-S result: {r:?}");
    // Whatever the host does, record it: the client MUST send low-S if this is an error.
    assert!(
        r.is_err(),
        "high-S was accepted: low-S normalization would not be required"
    );
}

// ---------- cost (local measurement, NOT a network number) ----------

#[test]
fn measure_cost_of_passkey_check_auth() {
    let (s, v) = setup_passkey();
    let measure = |s: &S, label: &str| {
        s.env.cost_estimate().budget().reset_default();
        assert_eq!(run(s, &v, &Opts::default()), Ok(()));
        std::println!(
            "COST {label}: cpu_instructions={} mem_bytes={}",
            s.env.cost_estimate().budget().cpu_instruction_cost(),
            s.env.cost_estimate().budget().memory_bytes_cost()
        );
    };
    measure(&s, "passkey_only");
    s.acct_client.set_account_pin(&s.jar, &s.v1);
    let fns = Vec::from_array(&s.env, [Symbol::new(&s.env, "withdraw")]);
    s.acct_client
        .set_guard(&fns, &Vec::from_array(&s.env, [s.v1.clone()]));
    measure(&s, "passkey_plus_account_pin_plus_guard");
}

// ---------- cross-language vector (scripts/lib/webauthn-vectors.mjs) ----------

fn unhex(s: &str) -> std::vec::Vec<u8> {
    (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap())
        .collect()
}

/// The browser-side generator (JS) and the on-chain verifier agree on every byte: the preimage
/// digest computed in JS equals the one Rust computes, and the verifier accepts the JS signature.
#[test]
fn js_generated_vector_matches_rust_preimage_and_verifies() {
    use ancla_webauthn_verifier::WebauthnVerifierContractClient;
    let v: serde_json::Value =
        serde_json::from_str(include_str!("../testdata/webauthn-vector.json")).unwrap();
    let s = |k: &str| std::string::String::from(v[k].as_str().unwrap());
    let e = Env::default();

    let ids = Vec::from_array(&e, [v["context_rule_ids"][0].as_u64().unwrap() as u32]);
    let payload: [u8; 32] = unhex(&s("signature_payload")).try_into().unwrap();
    let digest = AuthDigestPreimage {
        account: Address::from_str(&e, &s("account")),
        signature_payload: BytesN::from_array(&e, &payload),
        context_rule_ids: ids,
    }
    .digest(&e);
    assert_eq!(
        digest.to_array().to_vec(),
        unhex(&s("digest")),
        "preimage XDR differs between JS and Rust"
    );

    let verifier = e.register(WebauthnVerifierContract, ());
    let client = WebauthnVerifierContractClient::new(&e, &verifier);
    let ok = client.verify(
        &Bytes::from_slice(&e, &unhex(&s("digest"))),
        &Bytes::from_slice(&e, &unhex(&s("key_data"))),
        &Bytes::from_slice(&e, &unhex(&s("sig_data_xdr"))),
    );
    assert!(ok);
    // the same assertion for a different digest must fail (challenge no longer matches)
    let other = Bytes::from_slice(&e, &[9u8; 32]);
    assert!(client
        .try_verify(
            &other,
            &Bytes::from_slice(&e, &unhex(&s("key_data"))),
            &Bytes::from_slice(&e, &unhex(&s("sig_data_xdr"))),
        )
        .is_err());
}
