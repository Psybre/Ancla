// Software passkey signer for scripts and CI (T-07): an `authorizeEntry` callback that signs the
// auth entry of an Ancla/OZ smart account with a WebAuthn assertion produced in memory (no browser).
// Formats (OZ stellar-contracts@1f88887, see docs/internal/DECISIONES.md D-10):
//   digest = sha256(XDR{account, context_rule_ids, signature_payload}); challenge = base64url(digest);
//   signature is low-S; sig_data = XDR map{authenticator_data, client_data, signature};
//   key_data = 65-byte P-256 pubkey || credential id.
import { assertion, keyFromSeed } from './webauthn-vectors.mjs';
import { authPayloadScVal } from './core.mjs';

/**
 * @param account     C... address of the Ancla account
 * @param passkey     { privateKey, pub65, credentialId } (see keyFromSeed for a TEST-ONLY key)
 * @param verifier    C... address of the deployed WebAuthn verifier
 * @param ruleIds     number | number[]  one context-rule id per auth context
 */
export function passkeySigner(account, passkey, verifier, ruleIds) {
  const ids = Array.isArray(ruleIds) ? ruleIds : [ruleIds];
  return async (_preimage, payload) => {
    const a = assertion({
      privateKey: passkey.privateKey,
      pub65: passkey.pub65,
      credentialId: passkey.credentialId ?? 'credential-id-1',
      account,
      signaturePayload: Buffer.from(payload),
      contextRuleIds: ids,
    });
    return { signatureScVal: authPayloadScVal(verifier, a.key_data, ids, a.sigDataXdr), address: account };
  };
}

/** TEST-ONLY deterministic passkey (never a real credential). */
export const testPasskey = (seed = 5, credentialId = 'credential-id-1') => ({ ...keyFromSeed(seed), credentialId });
