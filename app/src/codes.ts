// Contract error codes the demo can show, with their meaning in both languages.
// Source: contracts/code-pin-policy (CodePinError 1–8) and contracts/ancla-account (PinError 101–112).
import type { Lang } from './copy';

export type CodeTone = 'bad' | 'neutral';
type Text = Record<Lang, string>;
export type CodeInfo = { name: string; short: Text; long: Text; tone: CodeTone };

const c = (name: string, short: Text, long: Text, tone: CodeTone = 'bad'): CodeInfo => ({ name, short, long, tone });

export const CODES: Record<number, CodeInfo> = {
  1: c('NotInstalled', { en: 'No pin installed', es: 'Sin pin instalado' }, {
    en: 'The policy has no pin for this account and rule.',
    es: 'La política no tiene un pin para esta cuenta y esta regla.',
  }, 'neutral'),
  2: c('WrongContext', { en: 'Wrong context', es: 'Contexto incorrecto' }, {
    en: 'The call is not a contract call, or its contract is not the pinned target.',
    es: 'La llamada no es a un contrato, o ese contrato no es el destino fijado.',
  }, 'neutral'),
  3: c('CodeChanged', { en: 'Code changed', es: 'Código cambiado' }, {
    en: 'The code the target runs today is not the hash pinned on the rule.',
    es: 'El código que corre hoy el destino no es el hash fijado en la regla.',
  }),
  4: c('Revoked', { en: 'Revoked', es: 'Revocado' }, {
    en: 'The hash of the target code is revoked or suspended in the registry.',
    es: 'El hash del código del destino está revocado o suspendido en el registro.',
  }),
  5: c('MissingSigner', { en: 'Missing signer', es: 'Falta un firmante' }, {
    en: 'A signer of the rule is missing among the authenticated signers.',
    es: 'Falta un firmante de la regla entre los firmantes autenticados.',
  }, 'neutral'),
  6: c('NotWasm', { en: 'Not Wasm', es: 'No es Wasm' }, {
    en: 'The target does not resolve to Wasm code.',
    es: 'El destino no resuelve a código Wasm.',
  }),
  7: c('AlreadyInstalled', { en: 'Already installed', es: 'Ya instalado' }, {
    en: 'A pin is already installed for this account and rule.',
    es: 'Ya hay un pin instalado para esta cuenta y esta regla.',
  }, 'neutral'),
  8: c('OnlyCallContract', { en: 'Contract calls only', es: 'Solo llamadas a contrato' }, {
    en: 'The policy only applies to a rule of type CallContract(target).',
    es: 'La política solo aplica a una regla de tipo CallContract(destino).',
  }, 'neutral'),
  101: c('AcctCodeChanged', { en: 'Account pin: code changed', es: 'Pin de cuenta: código cambiado' }, {
    en: 'A contract pinned at account level runs different code today.',
    es: 'Un contrato fijado a nivel de cuenta corre hoy otro código.',
  }),
  102: c('AcctRevoked', { en: 'Account pin: revoked', es: 'Pin de cuenta: revocado' }, {
    en: 'A contract pinned at account level runs a revoked or suspended hash. It applies to every rule, including rules without the policy.',
    es: 'Un contrato fijado a nivel de cuenta corre un hash revocado o suspendido. Aplica a todas las reglas, también a las que no tienen la política.',
  }),
  103: c('AcctNotWasm', { en: 'Account pin: not Wasm', es: 'Pin de cuenta: no es Wasm' }, {
    en: 'The contract pinned at account level no longer resolves to Wasm.',
    es: 'El contrato fijado a nivel de cuenta ya no resuelve a Wasm.',
  }),
  104: c('GuardNotWasm', { en: 'Guard: not Wasm', es: 'Guardia: no es Wasm' }, {
    en: 'The guarded contract does not resolve to Wasm.',
    es: 'El contrato con guardia no resuelve a Wasm.',
  }),
  105: c('GuardNotAllowed', { en: 'Guard: hash not allowed', es: 'Guardia: hash no permitido' }, {
    en: 'The contract code hash is not on the allowed list.',
    es: 'El hash del código del contrato no está en la lista permitida.',
  }),
  106: c('GuardRevoked', { en: 'Guard: revoked', es: 'Guardia: revocado' }, {
    en: 'The hash is allowed but revoked or suspended in the registry.',
    es: 'El hash está permitido pero revocado o suspendido en el registro.',
  }),
  107: c('RcvNoPin', { en: 'Receiver not pinned', es: 'Receptor sin pin' }, {
    en: 'Release attempted before the owner pinned the receiver code for this escrow.',
    es: 'Se intentó liberar antes de que el dueño fijara el código del receptor de este escrow.',
  }),
  108: c('RcvNotWasm', { en: 'Receiver: not Wasm', es: 'Receptor: no es Wasm' }, {
    en: 'The pinned receiver no longer resolves to Wasm.',
    es: 'El receptor fijado ya no resuelve a Wasm.',
  }),
  109: c('RcvCodeChanged', { en: 'Receiver code changed', es: 'Código del receptor cambiado' }, {
    en: 'The code the receiver runs today is not the pinned hash.',
    es: 'El código que corre hoy el receptor no es el hash fijado.',
  }),
  110: c('RcvRevoked', { en: 'Receiver revoked', es: 'Receptor revocado' }, {
    en: 'The receiver code hash is revoked or suspended in the registry.',
    es: 'El hash del código del receptor está revocado o suspendido en el registro.',
  }),
  111: c('RcvNotContract', { en: 'Receiver is not a contract', es: 'El receptor no es un contrato' }, {
    en: 'The receiver is not a Wasm contract, so it cannot be pinned.',
    es: 'El receptor no es un contrato Wasm, así que no se puede fijar.',
  }, 'neutral'),
  112: c('RcvHashMismatch', { en: 'Receiver hash mismatch', es: 'Hash del receptor distinto' }, {
    en: 'The expected hash is not the one the receiver resolves to today.',
    es: 'El hash esperado no es el que resuelve hoy el receptor.',
  }, 'neutral'),
};
