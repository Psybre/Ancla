# Decisiones

Registro de D-x. Plantilla: AGENTS.md §8.3.

## D-1 — Repo de trabajo e identidad de commits (2026-12-10 3:18 p. m. CR)
- Decisión: El repo de trabajo es https://github.com/Psybre/Ancla.git y **se queda público**. Los commits salen como `Psybre <142825992+Psybre@users.noreply.github.com>`, sin coautor y sin trailer de IA. Push a ese repo está permitido. No se crean otros repos, gists, issues ni posts. Sigue prohibido vincular a Esteban, ZEEK o Dev3pack (nombre real, correo personal, organización).
- Quién decidió: Esteban, en el chat del 10-dic-2026, 3:18 p. m. CR ("lo dejamos público"). La identidad Psybre la pidió antes, el mismo día.
- Motivo: Esteban rechazó pasar el repo a privado.
- Impacto en tareas: las IAs pueden pushear a `Psybre/Ancla`. El default de PLAN §14 que pedía repo privado hasta el 19-dic queda reemplazado por esta decisión.

## D-2 — Inscripción en la hackathon y Passport (2026-12-10 3:22 p. m. CR)
- Decisión: Esteban está inscrito en Build Your Bridge y tiene perfil de Stellar Passport.
- Quién decidió: Esteban, en el chat del 10-dic-2026, 3:22 p. m. CR.
- Motivo: lo confirmó él. No hay captura en el repo; la fuente es su palabra.
- Impacto en tareas: la entrega del 20-dic sigue en pie. No hay que replantear el plan por inscripción.

## D-3 — Idioma del README y del deck (2026-12-10 3:08 p. m. CR)
- Decisión: Inglés como idioma principal, con resumen en español.
- Quién decidió: default de PLAN §14, aceptado al pedir que se hiciera lo previo con los defaults.
- Motivo: el plan propone ese par para jurado SDF/OZ y para Stellar Chile.
- Impacto en tareas: T-18 y T-19.

## D-4 — Gobernanza del registro (2026-12-10 6:39 p. m. CR)
- Decisión: se acepta el diseño actual. Autorrevocación del publicador. Suspensión 1-de-N con vencimiento. Revocación permanente M-de-N. Un miembro puede volver a suspender el mismo hash cuando vence la suspensión anterior. La garantía real es la duración máxima de cada suspensión: 17 280 ledgers en la demo. No se agrega período de espera ni quórum de levantamiento. La demo corre con consejo 1-de-1 y acredita solo esa configuración. En la UI y en los textos no se dice que el registro impide una suspensión indefinida ni que el consejo está descentralizado. `docs/LIMITES.md` lo redacta Claude chat.
- Quién decidió: Esteban, 10-dic-2026, 6:37 p. m. CR. Reemplaza el default de PLAN §14 registrado a las 3:08 p. m. CR.
- Motivo: acepta el hallazgo de T-12. El registro solo impide extender una suspensión que sigue activa.
- Impacto en tareas: ningún cambio de contratos. T-10 y T-12 quedan con este diseño. La UI de T-13 dice exactamente esto.

## D-5 — Stretch en mainnet (2026-12-10 3:08 p. m. CR)
- Decisión: no. Solo se reconsidera si el corte del 14-dic está en verde, y hace falta aprobación de Esteban.
- Quién decidió: default de PLAN §14, aceptado al pedir que se hiciera lo previo con los defaults.
- Motivo: mainnet gasta XLM real.
- Impacto en tareas: S-02 no se hace ahora.

## D-6 — Nombre público (2026-12-10 3:08 p. m. CR)
- Decisión: "Ancla". Que no choque con otro proyecto del evento queda [NO VERIFICADO].
- Quién decidió: default de PLAN §14, aceptado al pedir que se hiciera lo previo con los defaults.
- Motivo: no hubo otro nombre.
- Impacto en tareas: README, deck y entrega.

## D-7 — Licencia (2026-12-10 3:24 p. m. CR)
- Decisión: MIT para el código de Ancla. El titular en el aviso es Psybre, la identidad pública del repo. La copia de referencia de Mainspring en `reference/poc/contracts/mainspring/` sigue en Apache-2.0, como declara su `Cargo.toml`. MIT no relicencia esos archivos.
- Quién decidió: Esteban, en el chat del 10-dic-2026, 3:24 p. m. CR, al aceptar la recomendación.
- Motivo: OpenZeppelin Stellar declara MIT, y el prototipo de Ancla vivía en ese workspace. Apache-2.0 no hacía falta para este proyecto.
- Impacto en tareas: `LICENSE` está en la raíz. T-02b debe fijar `license = "MIT"` en el `Cargo.toml` del workspace. No cambiar la licencia declarada de Mainspring.

## D-8 — Quién toca llaves (2026-12-10 3:08 p. m. CR)
- Decisión: solo Cursor. Llaves nuevas de testnet, fondeo solo con Friendbot, leídas del keystore de stellar. Las llaves de las pruebas anteriores no se reutilizan ni se transfieren. T-02 no las genera.
- Quién decidió: Esteban, 10-dic-2026, 3:00 p. m. CR (ya escrito en AGENTS.md §1.1 y §3.7). Coincide con el default de PLAN §14.
- Motivo: las demás IAs no tienen tareas que toquen secretos.
- Impacto en tareas: T-26 genera las cuatro identidades. T-08 y los actos los ejecuta Cursor.

## D-9 — Cómo se resuelve la dependencia de OpenZeppelin (2026-12-10 6:39 p. m. CR)
- Decisión: se acepta fijar OpenZeppelin `stellar-accounts` por git, revisión `1f88887cacd8b4788226db406dbee32527293858`, en vez de crates.io. Ya está así en el `Cargo.toml` del workspace.
- Quién decidió: Esteban, 10-dic-2026, 6:37 p. m. CR. Confirma el default que Claude Code aplicó a las 4:30 p. m. CR.
- Motivo: el commit de git es exacto. No se comprobó que la versión 0.8.0 de crates.io sea idéntica a esa revisión [NO VERIFICADO].
- Impacto en tareas: ningún cambio. El CI y los builds siguen necesitando acceso a GitHub.

## D-10 — Formato del signer passkey (WebAuthn), confirmado en el código de OZ @1f88887 (2026-12-10 5:10 p. m. CR)
- Decisión (hechos, no opiniones; fuente: `smart_account/storage.rs` y `verifiers/webauthn.rs`, y probados en `contracts/ancla-account/src/test_passkey.rs`):
  - (a) El verifier NO recibe el payload crudo del host. Recibe `digest = sha256(XDR(AuthDigestPreimage{ account, signature_payload (32 B del host), context_rule_ids }))`. El XDR es el de un `contracttype` struct: `ScVal::Map` con claves ordenadas (`account`, `context_rule_ids`, `signature_payload`).
  - (b) `clientDataJSON.challenge` = base64url **sin padding** (43 caracteres) de esos 32 bytes del digest. `type` debe ser exactamente `webauthn.get`. Máximo 1024 bytes de `clientDataJSON`. Se omite la validación de origin y de rpIdHash.
  - (c) La firma debe ser **low-S**. Observado: una firma high-S falla con `Error(Crypto, InvalidInput)`. El cliente debe normalizar (s = n − s si s > n/2) tras convertir DER → `r‖s` de 64 bytes.
  - Mensaje firmado por el passkey: `authenticatorData ‖ sha256(clientDataJSON)` (el autenticador hace el SHA-256 de ese mensaje). `authenticatorData` ≥ 37 bytes con flags UP (0x01) **y** UV (0x04) activos; BE/BS coherentes.
  - `key_data` = clave pública P-256 sin comprimir de 65 bytes ‖ credential id. `sig_data` = XDR de `ScVal::Map{ authenticator_data, client_data, signature }` (claves ordenadas), `signature` de 64 bytes.
  - Errores del verifier propios de OZ: 3114 ChallengeInvalid, 3116 PresentBitNotSet, 3117 VerifiedBitNotSet (rango 31xx, distinto de los 101–112 de la cuenta). Una firma criptográficamente inválida no devuelve `false`: el host aborta (`Error(Crypto, …)`); la auth falla igual.
- Quién decidió: no es decisión de dueño; es verificación técnica (Claude Code, T-05).
- Motivo: Cursor (T-06) necesita los bytes exactos del challenge y el formato de firma.
- Impacto en tareas: T-06 (cliente passkey), T-07 (firmante por software), T-08.
