import { authDigest, authPayloadXdr, sigDataXdr } from './auth-payload';
import { createPasskey, rpId, signPayload, type CreatedPasskey } from './passkey';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`falta #${id}`);
  return node as T;
};

let passkey: CreatedPasskey | null = null;

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(value: string): Uint8Array {
  const clean = value.trim().replace(/^0x/, '');
  if (clean.length % 2 !== 0 || /[^0-9a-f]/i.test(clean)) throw new Error('hex inválido');
  return Uint8Array.from(clean.match(/../g)!.map((byte) => Number.parseInt(byte, 16)));
}

function setStatus(id: string, message: string, isError = false) {
  const node = $(id);
  node.textContent = message;
  node.classList.toggle('error', isError);
}

$('rpid').textContent = window.isSecureContext
  ? `rpId de esta página: ${rpId()}. Un passkey creado aquí no sirve en otro dominio.`
  : 'Esta página no está en un contexto seguro. WebAuthn solo corre en localhost o HTTPS.';

$('create').addEventListener('click', async () => {
  setStatus('create-status', 'Esperando el diálogo del navegador…');
  try {
    passkey = await createPasskey();
    $('pubkey').textContent = hex(passkey.publicKey);
    $('cred').textContent = hex(passkey.credentialId);
    $('created').hidden = false;
    $('sign').toggleAttribute('disabled', false);
    setStatus('create-status', 'Passkey listo en este navegador.');
  } catch (error) {
    passkey = null;
    $('created').hidden = true;
    $('sign').toggleAttribute('disabled', true);
    setStatus('create-status', error instanceof Error ? error.message : 'No se pudo crear', true);
  }
});

$('sign').addEventListener('click', async () => {
  if (!passkey) return;
  setStatus('sign-status', 'Esperando la firma…');
  $('signed').hidden = true;
  try {
    const account = $<HTMLInputElement>('account').value.trim();
    const verifier = $<HTMLInputElement>('verifier').value.trim();
    const signaturePayload = fromHex($<HTMLInputElement>('payload').value);
    const contextRuleIds = $<HTMLInputElement>('rules').value.split(',').map((part) => Number(part.trim()));
    if (!account.startsWith('C')) throw new Error('la cuenta tiene que ser una dirección C…');
    if (!verifier.startsWith('C')) throw new Error('el verifier tiene que ser una dirección C…');
    if (contextRuleIds.some((id) => !Number.isInteger(id) || id < 0)) {
      throw new Error('las reglas tienen que ser números');
    }
    const digest = await authDigest({ account, signaturePayload, contextRuleIds });
    const assertion = await signPayload({ challenge32: digest, credentialId: passkey.credentialId });
    const sigData = sigDataXdr(assertion);
    const payload = authPayloadXdr({
      verifier,
      keyData: passkey.keyData,
      sigData,
      contextRuleIds,
    });
    $('digest').textContent = hex(digest);
    $('sig').textContent = hex(assertion.signature);
    $('auth').textContent = hex(payload);
    $('signed').hidden = false;
    setStatus('sign-status', 'Firma local lista. Todavía no se envió a la red.');
  } catch (error) {
    setStatus('sign-status', error instanceof Error ? error.message : 'No se pudo firmar', true);
  }
});
