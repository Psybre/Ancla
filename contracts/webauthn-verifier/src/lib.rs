//! WebAuthn (passkey) verifier for Ancla accounts.
//!
//! Copied without logic changes from the OpenZeppelin `multisig-smart-account/webauthn-verifier`
//! example (stellar-contracts@1f88887). Deployed once; many accounts reference it through
//! `Signer::External(verifier, key_data)`.
//!
//! * `key_data`: 65-byte uncompressed secp256r1 public key, followed by the credential id.
//! * `sig_data`: XDR of `WebAuthnSigData { signature: BytesN<64>, authenticator_data, client_data }`.
//! * `signature_payload` (what the account passes in): the 32-byte
//!   `sha256(XDR(AuthDigestPreimage { account, signature_payload, context_rule_ids }))`; the
//!   `challenge` of `clientDataJSON` must be its base64url (no padding) encoding.
#![no_std]
use soroban_sdk::{contract, contractimpl, xdr::FromXdr, Bytes, BytesN, Env, Vec};
use stellar_accounts::verifiers::{
    utils::extract_from_bytes,
    webauthn::{self, WebAuthnSigData},
    Verifier,
};

#[contract]
pub struct WebauthnVerifierContract;

#[contractimpl]
impl Verifier for WebauthnVerifierContract {
    type KeyData = Bytes;
    type SigData = Bytes;

    fn verify(
        e: &Env,
        signature_payload: Bytes,
        key_data: Self::KeyData,
        sig_data: Self::SigData,
    ) -> bool {
        let sig_struct =
            WebAuthnSigData::from_xdr(e, &sig_data).expect("WebAuthnSigData with correct format");

        let pub_key: BytesN<65> =
            extract_from_bytes(e, &key_data, 0..65).expect("65-byte public key to be extracted");

        webauthn::verify(e, &signature_payload, &pub_key, &sig_struct)
    }

    fn canonicalize_key(e: &Env, key_data: Bytes) -> Bytes {
        webauthn::canonicalize_key(e, &key_data)
    }

    fn batch_canonicalize_key(e: &Env, keys_data: Vec<Bytes>) -> Vec<Bytes> {
        webauthn::batch_canonicalize_key(e, &keys_data)
    }
}
