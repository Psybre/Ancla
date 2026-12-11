# PLAN — Ancla v2 ("permisos con código fijado")

> Documento de contexto completo del proyecto. Está escrito para que una IA o una persona que **no conoce nada** pueda leerlo y ejecutar. El plan operativo tarea por tarea y el reparto entre IAs está en `AGENTS.md` (mismo nivel que este archivo).
>
> Versión: 10-dic-2026, 1:02 p. m. (hora de Costa Rica, UTC-6). Autor: Grok Bot, con base en las pruebas y verificaciones hechas el 10-dic-2026.
> Dueño del proyecto y única persona del equipo: Esteban (compite solo).
> **Repo:** https://github.com/Psybre/Ancla.git. **Público**, por decisión de Esteban el 10-dic-2026, 3:18 p. m. hora de CR. No vincular a Esteban, ZEEK ni Dev3pack (ver D-1).
> **Paquete semilla:** `ancla-seed.zip` (✅ hecho el 10-dic-2026): `AGENTS.md`, `PLAN.md` y `reference/poc/` (prototipo probado en testnet).

**Leyenda de este documento**

| Marca | Significa |
|---|---|
| ✅ HECHO | Probado por nosotros; hay enlace a la tx de testnet, a un archivo o a un test local |
| 🟡 PROPUESTA | Diseño o plan todavía no construido ni decidido; **no es un resultado** |
| ⚠️ | Parcial o con matiz |
| [NO VERIFICADO] | Dato que no pudimos confirmar con una fuente directa; no citarlo como hecho |
| [DECIDE ESTEBAN] | Decisión pendiente del dueño (lista completa en la sección 14) |

Regla de oro: **no inventes resultados, citas, enlaces ni probabilidades.** Si algo no está en este documento o en los archivos de evidencia, es "no verificado".

---

## 0. Resumen en 12 líneas

1. **Qué es:** una *smart account* de OpenZeppelin (OZ) para Stellar/Soroban que **frena sus propios pagos y autorizaciones** cuando el código del contrato destino cambió respecto al que el usuario revisó (o cuando ese código fue revocado).
2. **Por qué ahora:** el protocolo 28 de Stellar (CAP-85, mainnet desde el 16-sep-2026) permite que una flota de contratos corra el Wasm que apunta una "etiqueta" (tag) controlada por un dueño. El dueño puede cambiar el código de todas las instancias con una sola transacción.
3. **El hueco:** una firma Soroban **no incluye el hash del Wasm** del contrato que se va a llamar. Un permiso de larga vida (agente, sesión, regla de cuenta) sobrevive a un upgrade del destino.
4. **Qué ya existe (lado operador):** Mainspring (timelock, pin por instancia, rollback), soroban-upgrade-manager, ReleaseProof, UpgradeTrace, OZ Timelock. Todos protegen **al operador o al proceso de upgrade**, no a la cuenta del usuario que ya otorgó permisos.
5. **Qué hace Ancla (lado cuenta):** en `__check_auth` compara el hash *resuelto hoy* del destino contra el hash fijado (pin) y contra un registro de revocación on-chain. Si no coincide, la tx falla on-chain.
6. **Estado:** el kill test del día 1 pasó en testnet (10-dic); el prototipo de Trustless Work (TW) y el "receptor fijado" también. Todo lo anterior es prototipo con llaves de testnet, **no está listo para entregar**.
7. **Bonus de la hackathon:** usar 2+ de {Reflector, Trustless Work, Passkey Kit/OZ smart accounts, ZK}. Ancla usa smart accounts OZ (con signer passkey, 🟡 por construir) + Trustless Work. Reflector y ZK se descartan (sección 7).
8. **Fechas clave:** construcción 8–20 dic; entrega **20-dic, 8:59 p. m. hora de Costa Rica** (según captura de Stellar Passport de Esteban; la hora exacta no se verificó en la página oficial); resultados 30-dic.
9. **Corte interno:** 14-dic funcionalidad completa en testnet; 15-dic a 19-dic documentación, video y buffer; meta de entrega: **19-dic** (el 20 queda de reserva).
10. **Nota honesta de Grok Bot:** ≈6,6/10 con rúbrica *no oficial*. No hay probabilidades de ganar.
11. **Reglas duras:** el repo de trabajo https://github.com/Psybre/Ancla.git se queda público (Esteban, 10-dic-2026, 3:18 p. m. CR); no vincular a Esteban/ZEEK/Dev3pack; **nunca imprimir llaves privadas**; no contactar a nadie ni publicar en otros canales sin aprobación.
12. **Siguiente acción concreta:** T-00 (confirmaciones de Esteban) y copiar el paquete semilla `ancla-seed.zip` (T-01, ✅ hecho) al repo `Psybre/Ancla`; luego T-02 (Cursor).

---

## 1. La hackathon: Build Your Bridge

Fuentes: página oficial de Rise In (https://www.risein.com/programs/build-your-bridge-hackathon), post de Tellus en LinkedIn, taller de Tellus del 10-dic (https://luma.com/7yrhg8nw) y la captura de Stellar Passport de Esteban. Resumen verificado el 8-dic y 10-dic-2026 (ver `build-your-bridge-top5.md`).

| Tema | Dato |
|---|---|
| Organizan | Stellar Chile (Tellus Cooperative), Stellar Türkiye y Rise In; apoyan Trustless Work y Reflector |
| Modalidad | En línea; builders de LatAm, Turquía y APAC |
| Tracks | Payments & Remittances · DeFi & Savings · Open / Builder Tools. Hay un segundo track, "Stellar Payments with Fystack & Gaian" (exige integrar una API de Fystack o Gaian): **Ancla no compite ahí** |
| Premios track principal | 600 / 300 / 200 USDC (según Rise In: 1.100 en total del track Build Your Bridge). Esteban cita además una mención de 100 USDC que sale solo en Passport [no aparece en Rise In] |
| Fechas | Registro 30-nov al 7-dic (el encabezado dice "cierra 9-dic": inconsistencia de la página). **Construcción 8 al 20-dic. Entrega 20-dic, 8:59 p. m. hora de Costa Rica** (solo en la captura de Passport; la hora exacta **no** se verificó en la página oficial). Juzgamiento 21 al 29-dic. Demo day y ganadores **30-dic** |
| Jurado | Stellar Chile / Tellus, Rise In, SDF (Stellar Development Foundation) y **Trustless Work** |
| Requisitos | Perfil de builder en **Stellar Passport con GitHub conectado** (si falta, el equipo queda descalificado) y **repo público enlazado en Passport**. Entrega: repo de GitHub + pitch deck + video demo (según el taller de Tellus del 10-dic) |
| Bonus | Combinar **2 o más** de: Reflector, Trustless Work, Passkey Kit / smart wallets, ZK en Soroban (ZK **no** es obligatorio). La lista oficial exacta de herramientas válidas **no se pudo leer** (la ficha de Passport carga con JavaScript) [NO VERIFICADO] |
| Qué hace fuerte una entrega | Demo funcional, README claro (qué hace, cómo correrlo y qué herramientas de Stellar usa) y un problema real |
| Rúbrica de esta edición | **NO publicada.** El 25/25/25/25 (innovación y creatividad, impacto en LatAm, uso del ecosistema Stellar, prototipo funcional) es **solo referencia**: viene del Ideatón Chile 2025 de Tellus (https://ideaton.telluscoop.com/). No presentarlo como la rúbrica oficial |

**Qué ha ganado antes con estos organizadores** (patrones, no garantía; fuente: `build-your-bridge-top5.md`):
- Find Your Way (Tellus × Passport, sep–oct 2026): 1.º Local402 (x402 con precio en moneda local vía Reflector, **en mainnet**), 2.º Tessera (voto secreto), 3.º Habeas. Mención a ACAN (smart account con passkeys y políticas de gasto para agentes de IA).
- Gana quien usa una primitiva real de Stellar con un usuario concreto; pesa mucho la demo viva (mejor en mainnet), repo pulido (CI, README, video) y los módulos de infraestructura también ganan.
- Nodus (compensación de deudas) ya ganó con este organizador; no es relevante para Ancla.

⚠️ **D-1 resuelta (10-dic-2026, 3:18 p. m. CR):** el repo de trabajo se queda público. Sigue prohibido vincular a Esteban, ZEEK o Dev3pack. **D-2 resuelta (10-dic-2026, 3:22 p. m. CR):** Esteban confirmó inscripción en Build Your Bridge y perfil de Stellar Passport.

---

## 2. El problema

### 2.1 Qué cambió: CAP-85 / Protocolo 28
- **CAP-85** (referencias ejecutables). En el protocolo 28 (mainnet desde el **16-sep-2026**, según stellar.org/protocol-upgrades: "Protocol 28 9/16/26 – CAP-0083, CAP-0085, CAP-0086") una instancia de contrato puede no apuntar a un hash de Wasm fijo, sino a una **referencia externa** (`ExecutableTagObject`) que controla un contrato dueño. Cambiar la referencia cambia el código de **todas** las instancias de la flota a la vez.
- `Address::executable()` devuelve `Wasm(hash_resuelto)`: el hash del código que **corre hoy**, no el de despliegue. ✅ (CAP-85, test de Mainspring y nuestra prueba p6 local; en testnet se usó dentro de `__check_auth`).
- Cambiar un tag **no emite** el evento de sistema `executable_update`. ✅ **HECHO en testnet** (día 1, chequeo 2d): `execute` de Mainspring solo emite `upgrade_executed` (evento de contrato de Mainspring). Un monitor que solo escuche el evento de sistema **no ve** upgrades de flota.
- Dentro de una misma transacción: llamada → cambio de tag → llamada = primero v1 y luego v2 (prueba local p1); si hay panic después del cambio, el tag revierte (p3). Falta confirmarlo en testnet [NO VERIFICADO en testnet].

### 2.2 Por qué es un problema para el usuario
- Una autorización Soroban firmada es `HashIdPreimageSorobanAuthorization` = {network_id, nonce, signature_expiration_ledger, invocation(contract, función, args, subinvocaciones)}. **No incluye el hash del Wasm** (stellar-xdr 28). Por eso una firma pendiente, o un **permiso de larga vida**, sigue válido aunque el código del destino cambie. ✅ (XDR; y demostrado on-chain en el día 1, chequeo 3c).
- El caso angosto: "firmo ahora y ejecuto después" con firma de 30 s (passkey-kit usa una ventana por defecto de 30 s, `DEFAULT_TIMEOUT_SECONDS = 30`). Eso exige un dueño malicioso coordinado.
- **El caso amplio (el que importa):** permisos de larga vida — reglas de contexto de OZ con `valid_until`, session keys, agentes. "Este signer puede llamar al contrato X" sigue vigente aunque X cambie de código.
- La mutabilidad oculta **está documentada y debatida** (no es un hallazgo nuevo): CAP-85 "Design Rationale"; discusión #1969 de stellar (brozorec de OZ objetó el 17 y 22-jul que "makes the management relationship invisible"; dmkozh respondió que hoy basta con un SEP). **No vendas Ancla como "descubrimos un problema oculto".** Se vende como "implementamos la defensa del lado de la cuenta que CAP-68 ya anticipaba".
- Evidencia real de la necesidad (no CAP-85): passkey-kit mantiene **4 hashes de wallets vulnerables de mainnet** (`update_signer` sin autorización) en una constante off-chain (`KNOWN_VULNERABLE_WALLET_WASM_HASHES`). Corregido en el código fuente (commit `dcc6e3dc9c`, 27-mar-2025), pero "deployed wallets keep the old code until their owner upgrades them". Matiz: **no es un caso CAP-85** (esas wallets se actualizan una por una). Sirve para mostrar que existe una **lista de hashes malos** y que hoy vive off-chain en un SDK.

### 2.3 Límite honesto que hay que decir siempre
dmkozh escribió en #1969 (21-jul): *"pinning implementation has very narrow guarantees and basically requires the pinned contract to have no (valuable) state"*. Un hash **no cubre**: estado/configuración, dependencias (token, oráculo) ni que el dueño cambie parámetros. También dijo (29-jun-2026) que un Wasm viejo vulnerable pero compatible *"is hard to detect… can't really do anything about that failure mode at the protocol level"*. Ancla **no resuelve eso**; lo mitiga con un registro de revocados que consume la cuenta.

---

## 3. Antecedentes y competencia (honesto)

El **concepto** de fijar implementaciones es del protocolo: CAP-68 (P23) da como motivación literal que las cuentas puedan *"pin the exact implementations of their dependencies… restricted authorization privileges to separate 'session' contracts without worrying about the change in the implementation"*. **El concepto no es novedoso.** Lo nuevo es la implementación como política/cuenta OZ, el registro de revocación consumible on-chain y la composición con CAP-85.

| Proyecto | Lado | Qué hace | Qué NO hace |
|---|---|---|---|
| **Mainspring** (github.com/mainspring-labs/mainspring-contracts; creado 5-oct-2026; 21 commits, todos del 5-oct, un autor; README "v0.1, unaudited"; 0 estrellas) | Operador | Contrato dueño ("Spring") de referencias CAP-85: `create_tag`, `propose`, `execute` (cualquiera, tras el timelock), timelock por tag que solo puede subir, `cancel` y `rollback` de **un solo paso** (admin o guardián), historial y eventos; factory; crate `mainspring-instance` con `attach`, `pin()` (convierte la instancia a hash directo) y `extend_ttl`. El Spring no tiene upgrade propio | **No bloquea downgrades** (✅ probado local p4: tras ejecutar v2, `propose(v1)` es aceptado; solo rechaza el mismo hash). Sin lista de revocados. Sin invariantes. Sin protección del lado del usuario. v0.1 sin auditar |
| soroban-upgrade-manager (ogenyialice120; creado 31-ago, último push 25-nov-2026) | Operador | Votos + timelock para `update_current_contract_wasm` | Nada de CAP-85 ni del lado del usuario |
| ReleaseProof (DNO8; 6-dic-2026, "judge walkthrough") | Operador | 2 passkeys aprueban el hash exacto del upgrade | Nada después del upgrade ni del lado del usuario. Probable competidor en alguna hackathon [NO VERIFICADO cuál] |
| UpgradeTrace (Dev-dave01; 8-dic-2026) | Off-chain | Indexa swaps de Wasm | No resuelve tags CAP-85 (lo dice su README). Sin enforcement |
| Discusión #1969 de stellar | Debate | Define el estado de la discusión sobre mutabilidad oculta | No es software |
| OZ Timelock (`stellar-governance` 0.8.0: módulos `governor`, `timelock`, `votes`) | Operador | Timelock genérico | Nada del lado de la cuenta |
| OZ `stellar-upgrader-cli` | Off-chain | Plugin de CLI que revisa antes de hacer un upgrade | No compite |
| passkey-kit / smart-account-kit | SDK | Verifica el código de *su* wallet al conectar (`verifyWasmHash`, activo por defecto para resolución no confiable desde v0.16.0, 4-ago-2026); trae la lista off-chain de hashes vulnerables | Sin enforcement on-chain para contratos que la cuenta llama; sin registro reutilizable |
| Soneso (SDK iOS) | SDK | Resuelve referencias CAP-85 del lado del cliente (`getExternalRefWasmHash`) y advierte que repuntar el tag cambia el código | No encontramos un "check antes de firmar" como tal |
| OZ `stellar-accounts` (al 4-dic, commit `1f88887`) | Cuenta | Políticas existentes: threshold, weighted, spending_limit, recipient_guard, social_recovery | **Ninguna fija el código del destino** (el ejecutable solo aparece para contextos `CreateContract`; las reglas `CallContract(address)` son por dirección). No buscamos en todo el ecosistema [NO VERIFICADO exhaustivo] |

**Diferenciación:** todos protegen al **operador** o al **proceso de upgrade**. Ancla protege a **la cuenta del usuario que ya otorgó permisos**, **on-chain**, en el punto de uso, sin depender de indexadores ni de la UI.

**Qué le pasó al núcleo original de Ancla:** Mainspring cubre en gran parte lo que Ancla vendía originalmente (timelock con ventana de salida, pin por instancia, rollback de flota, dueño no-upgradeable). Ese núcleo "operador" bajó a ~5,5. Por eso Ancla v2 se reenfocó en el **lado de la cuenta** y usa a Mainspring como dueño real de flota en la demo (interoperabilidad, no competencia).

---

## 4. La solución: arquitectura

### 4.1 Idea en una frase
La cuenta del usuario no "confía en la dirección"; confía en **(dirección, código)**. Cada vez que autoriza una llamada, comprueba que el código **que corre hoy** en el destino sea el que fijó (pin) y que ese código **no esté revocado** en un registro on-chain.

### 4.2 Componentes (✅ = existe como prototipo de testnet; el código vive en `src/oz/examples/ancla/` dentro de la carpeta de pruebas y hay que llevarlo a un repo propio, ver T-02)

| Componente | Qué hace | Estado |
|---|---|---|
| `revocation-registry` | Registro **append-only** de hashes revocados. `__constructor(admin)`, `revoke(hash)` (solo admin, sin "unrevoke"), `is_revoked(hash)`; evento `revoked`. Estado en **persistent** con `extend_ttl` de 3.000.000 ledgers | ✅ v0 (admin único). 🟡 v1 con gobernanza asimétrica (Día 3) |
| `code-pin-policy` | Política OZ para reglas `CallContract(target)`. En `enforce` lee `target.executable()` y exige que sea `Wasm(pinned)` y que no esté revocado. Tiene `repin(account, rule_id, new_hash)` y `get_pin`. Parámetros: `{target, pinned, registry}` | ✅ |
| `pinned-account` | Cuenta OZ multisig + **pins a nivel de cuenta** (`set_account_pin(target, hash)`): en `__check_auth`, **antes de evaluar cualquier regla**, revisa cada contexto que llame a un contrato pineado | ✅ |
| `code-guard-account` | Lo anterior + `set_guard(fns, allowed_hashes)`: para cualquier contexto que llame a una función guardada (`fund_escrow`, `approve_milestones`, `release_funds`) en **cualquier** contrato, exige que el hash resuelto esté en una lista permitida y no esté revocado | ✅ |
| `receiver-pin-account` | Lo anterior + `pin_receiver(escrow, expected_hash)` y `receiver_pins()`: fija el código del **receptor** de un escrow de Trustless Work (ver sección 6) | ✅ |
| Mainspring (Spring + instancias tipjar v1/v2) | Dueño real de la flota en la demo | ✅ (externo, commit `e16cbf9`) |
| Verifier ed25519 (ejemplo OZ `multisig_ed25519_verifier_example`) | Firmante del probe | ✅ |
| Verifier WebAuthn/passkey (ejemplo OZ `examples/multisig-smart-account/webauthn-verifier`) | Para el signer passkey | 🟡 existe en OZ, **no desplegado ni probado por nosotros** |
| UI + signer passkey de navegador | Demo visual y firma con passkey | 🟡 Días 2 y 4 |

### 4.3 Por qué la protección tiene que vivir en `__check_auth` de la cuenta (hallazgo clave)
- El **firmante elige la regla** (un id de regla por contexto de auth). Si la protección vive solo en la política de una regla, un signer que también esté en otra regla sin política **la evita**. ✅ **Demostrado en testnet** (día 1, 3f): el dueño agrega una regla Default "agent-any" y el agente retira con B revocado → el bypass funciona.
- **Cierre:** un pin a nivel de cuenta que se valida en `__check_auth` antes de cualquier regla. ✅ (día 1, 3g: el mismo intento falla on-chain con #102).
- Higiene complementaria: un signer de agente **no debe** estar en reglas Default.

### 4.4 Flujo de `__check_auth` en el prototipo actual (`receiver-pin-account`)
Orden real en el código:
1. **Guard** (si `set_guard` tiene funciones): para cada contexto cuyo `fn_name` esté guardado → hash resuelto del contrato ∈ lista permitida (si no, **#105**) y no revocado (si lo está, **#106**); si no es Wasm, **#104**.
2. **Receiver pins:** para contextos `release_funds` o `approve_and_release_milestones` → debe existir pin del escrow (si no, **#107**); el receptor pineado debe seguir resolviendo al hash fijado (si no, **#109**; si ya no es Wasm, **#108**); y ese hash no revocado (si lo está, **#110**).
3. **Pins de cuenta:** para contextos hacia un contrato pineado → hash igual al pin (si no, **#101**), no revocado (**#102**), es Wasm (**#103**).
4. `smart_account::do_check_auth(...)` de OZ (reglas, signers, políticas).

### 4.5 Códigos de error reales (de los archivos fuente)

`code-pin-policy` (`CodePinError`):

| # | Nombre | Cuándo | Probado on-chain |
|---|---|---|---|
| 1 | NotInstalled | no hay pin instalado para (cuenta, regla) | ❌ no |
| 2 | WrongContext | contexto no es llamada a contrato o el contrato ≠ target | ❌ no |
| 3 | CodeChanged | hash resuelto ≠ pin | ✅ día 1 (3c) |
| 4 | Revoked | hash en el registro | ✅ día 1 (3e) |
| 5 | MissingSigner | falta un signer de la regla entre los autenticados | ❌ no |
| 6 | NotWasm | el destino no resuelve a Wasm | ❌ no |
| 7 | AlreadyInstalled | pin ya instalado | ❌ no |
| 8 | OnlyCallContract | regla no es `CallContract(target)` | ❌ no |

Cuenta (`PinError`, comparte enum entre `pinned-account`, `code-guard-account` y `receiver-pin-account`):

| # | Nombre | Cuándo | Probado on-chain |
|---|---|---|---|
| 101 | AcctCodeChanged | contrato con pin de cuenta cambió de código | ❌ no (probado #102, no #101) |
| 102 | AcctRevoked | contrato con pin de cuenta está revocado | ✅ día 1 (3g) |
| 103 | AcctNotWasm | el contrato pineado ya no resuelve a Wasm | ❌ no |
| 104 | GuardNotWasm | contrato guardado no resuelve a Wasm | ❌ no |
| 105 | GuardNotAllowed | hash fuera de la lista permitida | ✅ TW (fondeo y aprobación sobre copia) |
| 106 | GuardRevoked | hash permitido pero revocado | ❌ no |
| 107 | RcvNoPin | release sin pin de receptor | ✅ receptor fijado |
| 108 | RcvNotWasm | receptor pineado ya no es Wasm | ❌ no |
| 109 | RcvCodeChanged | código del receptor cambió | ✅ receptor fijado |
| 110 | RcvRevoked | hash del receptor revocado | ❌ no |
| 111 | RcvNotContract | `pin_receiver` sobre un receptor que no es contrato Wasm | ❌ no |
| 112 | RcvHashMismatch | `expected_hash` ≠ hash resuelto hoy del receptor | ❌ no |

Registro v1 (`RegistryError`, T-10; gobernanza asimétrica, ver §4.8). Probados **solo en tests locales**, no on-chain:

| # | Nombre | Cuándo |
|---|---|---|
| 201 | NotMember | quien llama a `suspend`/`propose_revoke`/`approve_revoke` no es miembro del consejo |
| 202 | BadSuspension | `until_ledger` no está en el futuro o excede `max_suspend_ledgers` |
| 203 | AlreadySuspended | ya hay una suspensión activa sobre ese hash (no se extiende) |
| 204 | AlreadyRevoked | el hash ya está revocado de forma permanente |
| 205 | AlreadyApproved | el miembro ya aprobó esa propuesta |
| 206 | NoProposal | `approve_revoke` sin propuesta abierta |
| 207 | BadConfig | constructor: sin miembros, duplicados, umbral fuera de 1..=N o suspensión máxima 0 |

Todo lo marcado "no" necesita al menos un test local en el repo final (tarea T-03/T-04 de `AGENTS.md`). Cuidado: los números 101 a 112 son del contrato custom de la cuenta; los errores propios de OZ (`SmartAccountError`) tienen otro rango [NO VERIFICADO el rango exacto].

### 4.6 Restricciones técnicas que aprendimos (críticas para quien programe)
- **Reentrada:** `__check_auth` **no puede llamar de vuelta** al contrato que está en la pila de llamadas (el escrow). Por eso el receptor de un escrow se fija **antes** (`pin_receiver` lee `get_escrow().roles.receiver` fuera de auth) y se guarda por dirección de escrow. Lecturas de contratos que **no** están en la pila (registro, `executable()` de otros) sí están permitidas.
- **Simulación de grabación (record mode) no ejecuta `__check_auth`:** su footprint no trae las entradas que lee la autenticación custom (registro, referencia del tag, código). Una simulación que falla **no devuelve footprint**. Por eso, para demostrar un fallo *on-chain* hay que reenviar la tx con el footprint de la simulación previa a la falla (y añadir las entradas faltantes). **Ojo:** un fallo por footprint incompleto no prueba nada; hay que verificar el código de error en los eventos de diagnóstico (scripts `diag*.mjs`).
- Un id de regla **por contexto** de auth. El fondeo de un escrow trae 2 contextos (`fund_escrow` y el `transfer` interno del token).
- `valid_until` de una regla OZ es un número de ledger (`Option<u32>`); el probe lo dejó en `None`.
- Archivado: desde el protocolo 23 (CAP-62/66), una entrada persistente archivada que está en el footprint se **restaura automáticamente** (renta); no se lee "ausente". **Regla de diseño:** nunca guardar revocaciones en storage `temporary`. Falta archivar una entrada real en testnet [NO VERIFICADO en testnet].
- Límites de testnet medidos: tx_max_instructions 400M, tx_max_disk_read_bytes 200.000, tx_max_write_bytes 132.096, 200 entradas de lectura/escritura, tamaño máximo de tx 132.096 bytes. Muy por encima de lo que usamos.
- SDK JS `@stellar/stellar-sdk` 17.5.0 usa **propiedades** en XDR, no métodos (p. ej. `ContractDataDurability.persistent`). Los helpers `G(obj, nombre)` en `js/lib.mjs` lo manejan.
- Entradas de auth `addressV2`: hay que firmarlas igual (el primer intento del día 1 falló por no firmarlas).
- `TransactionBuilder` muta el número de secuencia: construir con una `Account` nueva cada vez.

### 4.7 Cómo se firma una auth de smart account OZ (receta del probe, ed25519)
```
preimage = ScMap{ account: <addr de la cuenta>, context_rule_ids: Vec<u32> (uno por contexto), signature_payload: <bytes 32 del payload de Soroban> }
digest   = sha256( XDR(preimage) )
sig      = signer.sign(digest)
AuthPayload = ScMap{ context_rule_ids: Vec<u32>, signers: Map{ External(verifier, pubkey) -> sig } }
```
(Ver `smartSigner` y `smartSignerN` en `js/lib.mjs` y `js/twlib.mjs`.) Para **passkey/WebAuthn**: el verifier de OZ valida que el `challenge` de `clientDataJSON` sea el base64url de los 32 bytes del `signature_payload` que recibe, y `sig_data` es el XDR de `WebAuthnSigData{ signature: BytesN<64>, authenticator_data: Bytes, client_data: Bytes }`; `key_data` = clave pública secp256r1 sin comprimir de 65 bytes + credential id (variable). Qué bytes exactos se pasan como challenge desde el cliente (¿el `digest` anterior?) **hay que confirmarlo leyendo `packages/accounts/src/smart_account/storage.rs` y `verifiers/webauthn.rs`** antes de programar la UI [NO VERIFICADO].

### 4.8 Gobernanza de revocación asimétrica 🟡 PROPUESTA (Día 3)
Hoy el registro tiene un solo admin (v0). Propuesta **para decidir** [DECIDE ESTEBAN, D-4]:
- **Auto-revocación del publicador:** `self_revoke(publisher, hash)` con `publisher.require_auth()`. La revocación queda **ligada al publicador** (`RevokedBy(publisher, hash)`), no global: así nadie puede griefear el hash de otro. La cuenta que fija un destino puede fijar también un `trusted_publisher` y el chequeo es `is_revoked(hash) || revoked_by(trusted_publisher, hash)`.
- **Suspensión 1 de N con vencimiento:** cualquier miembro del consejo puede suspender un hash por un máximo de T ledgers (frena adopciones y ejecuciones nuevas; **no** detiene código que ya corre sin un rollback del dueño de flota).
- **Revocación permanente M de N** (con timelock opcional): irreversible (append-only).
- Evento indexable `revoked` / `suspended`.
- Límite: solo protege a quien **consulta** el registro (una cuenta o un SDK).

---

## 5. Cómo encaja Mainspring en la demo
- Mainspring es el **dueño real** de la flota: el Spring tiene los tags; las instancias (jar1, jar2) se crean por referencia externa `(spring, "tipjar")`.
- Se usan los contratos de ejemplo de Mainspring `tipjar-v1` (Wasm A) y `tipjar-v2` (Wasm B).
- Cambiar A→B = `propose` + `execute` (con delay 0 en testnet; en producción el delay sería ≥ ventana de salida).
- **Mainspring no impide downgrade** (probado). Por eso el registro de revocados de Ancla aporta algo que Mainspring no tiene.
- Al final del día 1, la etiqueta "tipjar" quedó apuntando a B (B revocado); `jar2` quedó pineada con `pin()` a B (ya no sigue la etiqueta). La demo final se redesplegará limpia (Día 2).

---

## 6. Trustless Work (TW): segundo acto y segundo bonus

### 6.1 Qué es TW y qué verificamos
TW es una plataforma de escrows en Soroban. Es parte del jurado y apoya la hackathon. Verificado el 10-dic-2026 (`trustless-work.md`):
- Las fábricas oficiales de **testnet y mainnet** son de las ramas `*-v2-cctp`. Guardan un `ApprovedWasmHash` y `tw_new_*_escrow` **rechaza cualquier otro `wasm_hash`** (error `#29` en single, `#28` en multi). ✅ simulado en las 6 fábricas de testnet.
- Fábrica single actual de testnet: `CD4UZWN7MRMW7B6C74F6ES4YMKTZGGN6UBRSDCA5QKNQSRZYS6EPTZEQ`, hash oficial `20acea4875ad1fa39b538e922f2561b5df7685cafe871958e87693e6d259b9c3`. Mainnet single: `CCSUCH5ZPGLS4Q7VQR7LONZWAHUVE54T4FHQR2OJNWQNPY3IX72RJR4B` (hash `48cc3fae…3deb`). **Leer los hashes del storage de la fábrica, nunca copiarlos de un doc** (el doc del visor trae un typo en el hash de la multi).
- Las escrows oficiales **no tienen función de upgrade**: el hash de una escrow no cambia en el tiempo.
- TW **ya aplica una lista de hashes aprobados** en su fábrica y en su indexer. Una escrow con otro hash es "invisible" para el indexer. El **visor** de TW decide "escrow válida" solo por la forma del storage (leído en el código, no probado en la UI).
- Una vez fondeada, los **roles quedan fijos** (cambiarlos → `EscrowPropertiesMismatch`).
- `release_funds(release_signer, trustless_work_address)` paga 0,3 % de fee a `trustless_work_address` y el neto a `roles.receiver`.
- Validaciones del escrow: el admin debe ser distinto de los demás roles; el dispute resolver debe diferir de aprobadores, proveedores, releasers, receiver y platform; el milestone target ≤ número de aprobadores.

### 6.2 Dos ángulos probados (y cuál es mejor)
**Ángulo 1 — Guardia por lista de hashes (prototipo `code-guard-account`):** la cuenta del agente solo fondea y aprueba escrows cuyo código resuelto es un hash oficial de TW. ✅ Probado en testnet con una copia (wasm oficial + sección custom, misma interfaz) bloqueada con `#105`. Veredicto honesto: **modesto**. TW ya lo hace en fábrica e indexer; las escrows son inmutables, así que no hay "upgrade silencioso". Presentarlo como "llevar su lista a la firma, on-chain", **no** como un hueco de TW. La amenaza es plausible pero acotada y **no hay incidente documentado**: aplica cuando una dirección `C…` llega fuera de la plataforma (chat, correo, otro agente) y el pagador confía en "se ve como escrow de TW".

**Ángulo 2 — Receptor fijado ("code-pinned receiver"):** proteger **a quién paga** la escrow (su `receiver`, un contrato en un tag de Mainspring), no la escrow. ✅ Probado en testnet con el wasm oficial de TW y la fábrica oficial. Encaja mejor con la tesis de Ancla porque el receptor **sí** es actualizable (Mainspring) y usa tres piezas del ecosistema (Mainspring, smart account OZ, TW).

**Recomendación:** demo principal = Mainspring (actos 1 y 2). **Acto 3 = ángulo 2 (receptor fijado)**, y mencionar el ángulo 1 en una diapositiva o en una frase como "además, solo fondea escrows con código oficial".

### 6.3 Respuestas a los chequeos del receptor fijado (✅ en testnet)
- ¿Una dirección C puede ser `approver` y `release_signer` en la fábrica v2 actual? **Sí.**
- ¿El receiver puede ser una dirección C y el release le transfiere? **Sí** (neto de la fee de 0,3 %). La ruta CCTP (cross-chain) solo se activa si el receiver registra un destino cross-chain.
- ¿Cómo lee el guard el receiver, si está en el storage del escrow y no en los args? Con **`pin_receiver(escrow, expected_hash)`**, llamada normal (fuera de auth) que lee `get_escrow().roles.receiver`, exige que `receiver.executable() == Wasm(expected_hash)` y guarda el pin por dirección de escrow. Se hace **después de fondear** (antes de fondear los roles pueden cambiar). En `__check_auth` solo se compara.

### 6.4 Evidencia que existe sobre contratos como roles/receptores en TW
- Nota del repo de TW `agentic-escrow-research` (2-nov-2026): contratos C como approver, release_signer, platform y dispute resolver en escrows single-release de testnet; **el receiver y el service provider eran cuentas clásicas**; multi-release no probado; prototipo sin auditar. Es evidencia de roles C, **no de receiver C**.
- Muestra de 10 escrows antiguos de testnet: todos con roles G. Muestra pequeña, no representativa.
- Mainnet: no revisado [NO VERIFICADO]. Documentación de TW sobre "vault" como receptor: no encontramos [NO VERIFICADO fuera de lo clonado].
- ⇒ "Nadie usa receptores contrato en TW hoy" **puede ser cierto**; no tenemos evidencia en contra. Ver la respuesta preparada en la sección 11.

### 6.5 Cómo presentarlo sin atacar a TW
> "Trustless Work ya identifica sus escrows por hash aprobado en la fábrica y en el indexer. Ancla es una **capa opcional del lado del pagador**: la cuenta que aprueba y libera el escrow comprueba, en el momento de firmar, que el contrato que recibirá el dinero sigue corriendo el código que el usuario revisó. TW queda intacto: usamos su fábrica oficial y su wasm oficial."

---

## 7. Por qué Reflector y ZK se descartaron (juicio de diseño, no un hallazgo)

| Opción | Decisión | Razón |
|---|---|---|
| **Reflector** (oráculo de precios) | Descartado | Ancla no necesita un precio. Meterlo sería "logo pegado". En la fase de selección se verificó que Reflector sí está en testnet y mainnet (p. ej. MXN en testnet), pero sirve a ideas de precios en moneda local, no a Ancla |
| **ZK en Soroban** | Descartado | No es obligatorio; no hay un uso natural dentro del chequeo de hash/revocación; sumaría riesgo y tiempo a un proyecto de un solo desarrollador |
| **Trustless Work** | **Elegido** como segundo bonus | Usa herramientas reales de TW (fábrica oficial, `fund_escrow`, `approve_milestones`, `release_funds`); TW está en el jurado; encaja con su discurso de pagos de agentes |
| **Passkey Kit / OZ smart accounts** | **Elegido** (núcleo) | La cuenta es una smart account OZ. **Para evitar ambigüedad sobre si "OZ smart account" cuenta como "Passkey Kit / smart wallets", la demo debe firmar con un passkey real** (tarea T-06/T-07). La lista oficial de herramientas del bonus no se pudo leer [NO VERIFICADO] |

---

## 8. Lo ya probado (con enlaces)

Todo en **Stellar testnet** (protocolo 28 al momento de esas pruebas), 10-dic-2026, con llaves nuevas de testnet fondeadas solo con friendbot. A las 3:45 p. m. CR del mismo día, `stellar network info --network testnet` reportó Protocol Version 30 (T-26). La passphrase de testnet no cambió. Herramientas: stellar-cli 30.0.1, `@stellar/stellar-sdk` 17.5.0, soroban-sdk 28.0.0, OZ stellar-contracts 0.8.0 (commit `1f88887`), Mainspring (commit `e16cbf9`). Los informes completos están en `ancla-probe/dia1-testnet.md`, `ancla-probe/trustless-work.md`, `ancla-probe/tw-receptor-fijado.md` y `ancla-v2-verificacion.md`. La bitácora de transacciones está en `ancla-probe/txlog.jsonl`.

### 8.1 Verificación de las afirmaciones de dos IAs (ancla-v2-verificacion.md, 10-dic)
- ✅ `Address::executable()` devuelve el hash resuelto para referencias CAP-85.
- ✅ Una autorización firmada sigue valiendo tras un upgrade (por XDR y por la prueba on-chain 3c).
- ✅ OZ no trae una política que fije el hash del destino (al 4-dic).
- ✅ Mainspring existe, v0.1 sin auditar; no bloquea downgrades; **no** emite `executable_update` al cambiar el tag (probado en testnet).
- ❌ "Mutabilidad oculta no documentada por SDF": **falso**; está documentada y debatida.
- ❌ "verifyWasmHash viene apagado por defecto": desactualizado (activo por defecto desde 0.16.0).
- ❌ "Los 4 hashes de passkey-kit no existen": **falso**; sí existen (SECURITY.md y `src/constants.ts`).
- ⚠️ Zenex "sacó el upgrade de su governance": no verificado. Su documentación (2-oct-2026) dice que el dueño puede actualizar mercado, oráculo y factory, y que es una sola cuenta sin timelock.
- ⚠️ Las notas que dieron otras IAs (7,8 y 7,6) estaban **infladas**.

### 8.2 Día 1 — kill test en testnet (criterio de abandono NO activado)

Veredicto del día 1: la política **sí puede leer** `executable()` del destino dentro de `enforce` / `__check_auth`; una firma pendiente hecha antes del cambio de tag queda rechazada on-chain; el bypass por otra regla es real si la protección vive solo en la política y se cierra a nivel de cuenta.

| # | Chequeo | Resultado | Tx |
|---|---|---|---|
| 1 | Instalar stellar-cli ≥25.2 y wasm32v1-none | PASA (30.0.1) | – |
| 2a | Mainspring como dueño de la flota; 2 instancias (jar1, jar2) por referencia externa (spring, "tipjar") apuntando a A | PASA | create_tag [092bf209…](https://stellar.expert/explorer/testnet/tx/092bf20975a0c7983ac65c97dc28de7fde80018dfe8755df0733a94072370eaa), jar1 [39ac5de6…](https://stellar.expert/explorer/testnet/tx/39ac5de68c7d7938cf27bd88e2abc1cba9437e2260029b048876b55d38558875), jar2 [5c679a5d…](https://stellar.expert/explorer/testnet/tx/5c679a5d824905e008c02e8457f0f65193bc6c7866374c4a76d3d8b7260786aa) |
| 2b | Cambiar la etiqueta A→B (propose + execute, delay 0) | PASA | propose [008c24b5…](https://stellar.expert/explorer/testnet/tx/008c24b5b728f9a1c74baac208c1c7793d6e7e74f77bd1b4dfdaa926c5bc2960), execute [3951665e…](https://stellar.expert/explorer/testnet/tx/3951665ea8aca110dd88b7990b11d400fe10d94be184db7d11c46de068ca8506) |
| 2c | Las instancias resuelven B | PASA: jar1.version()=2 y jar2.version()=2 por simulación, y la instancia sigue en external_ref (spring, tipjar) | (lectura) |
| 2d | ¿Se emite `executable_update` al cambiar la etiqueta? | **NO.** El execute solo emite el evento de contrato `upgrade_executed` de Mainspring más los eventos de fee; no hay evento de sistema. Control: `jar2.pin()` (update_current_contract) sí emite el evento de sistema `executable_update` (tipo 0) | control [a2d67ed1…](https://stellar.expert/explorer/testnet/tx/a2d67ed1d14e31ac90f01c0ccdb91c6cfca5a2949cae352fcc6ab183b21cb338) |
| 3a | Cuenta OZ con regla de agente CallContract(jar1), firmante External(verifier, agent) y política code_pin con pinned=A | PASA (regla id=1) | [b6000c81…](https://stellar.expert/explorer/testnet/tx/b6000c8165345d8a4aeb0736b0ed8bd14abe989015070401ed520c2fc8430378) |
| 3b | El agente retira con código A | PASA | [2f1baf61…](https://stellar.expert/explorer/testnet/tx/2f1baf61fce330962fbbf71ed14186547168d59d7708b46081c28c9952b34e6e) |
| 3c | **La misma autorización pre-firmada falla después de A→B, sin firma nueva** | PASA: falla on-chain con contract error #3 CodeChanged dentro de `enforce` | [8c13f616…](https://stellar.expert/explorer/testnet/tx/8c13f6163925c16e0f15c4888cb9b94d8c8f435ac87251b3c57473bee901a1b2) |
| 3c' | Una llamada nueva del agente después del cambio | Falla en simulación: Error(Auth, InvalidAction) (la política) | – |
| 3d | El dueño re-pinea a B (repin, regla 0) y el agente vuelve a operar | PASA | repin [802580b6…](https://stellar.expert/explorer/testnet/tx/802580b63ee5e6b39036194e8aef6a8ab88ff0ad06fe118a2ee9d7f363984315), retiro [65464404…](https://stellar.expert/explorer/testnet/tx/6546440483a9ca05c26247f90e4f79d1f6d80670b2941c01c61a350804b0df00) |
| 3e | **Un hash revocado queda bloqueado** | PASA: revoke(B) y luego el retiro falla on-chain con #4 Revoked | revoke [868a167c…](https://stellar.expert/explorer/testnet/tx/868a167c79c5114269b1844d15f5858fdb5e9f74e084cdc3f76229d15827d47b), fallo [b08fd5ca…](https://stellar.expert/explorer/testnet/tx/b08fd5cafdbb6a309b61025724b55c45404abdde1b6ee2c5d7dcad57036b2742) |
| 3f | **Bypass por otra regla:** el dueño agrega una regla Default "agent-any" (mismo firmante, sin política) y el agente retira con B revocado | **EL BYPASS FUNCIONA** solo con la política | regla [bfa08f42…](https://stellar.expert/explorer/testnet/tx/bfa08f42ae211d971d714346d82786ece3a27777b8016a71f253c8ca8a5019a5), bypass [b0967bea…](https://stellar.expert/explorer/testnet/tx/b0967bea7ff6dbae9411cc65e3a5caa4a23ea9c6fee880d38ec6fac6ae827d28) |
| 3g | **Cierre del bypass:** pin a nivel de cuenta (`set_account_pin(jar1,B)`) que se valida en `__check_auth` antes de cualquier regla | PASA: el mismo intento por la regla 2 falla on-chain con #102 AcctRevoked | pin [de365c7b…](https://stellar.expert/explorer/testnet/tx/de365c7bd0e5380a1ab0b0e5541f3b60ec6d888b67becec0b4f0bd349b244403), fallo [0e8fa94f…](https://stellar.expert/explorer/testnet/tx/0e8fa94f93c293d4774549598a10eaa136855a553804dbb83f9ef27790243833) |
| 3h | Falla cerrado si la referencia o la entrada está archivada | PASA por diseño y parcialmente [NO VERIFICADO en testnet]. Ver la sección siguiente | (prueba local) |

Notas del día 1: las fallas on-chain se forzaron enviando la tx con el `SorobanTransactionData` de antes del cambio (resourceFee 50M) y los códigos (#3, #4, #102) se leyeron de los eventos de diagnóstico (`js/diag.mjs`). Archivado: ✅ prueba local (3,6 M ledgers de avance; `executable()` siguió resolviendo A); en red se espera restauración automática (fuente: dmkozh en la discusión de CAP-68, github.com/orgs/stellar/discussions/1626) [no probado en testnet]. Todo el estado de Ancla es persistent o instance; si falta el pin, la política falla con `NotInstalled (#1)`: no hay camino fail-open por archivado.

**Costos (fees cobrados, stroops):** agregar una regla con política 2.529.019 (4,63 M instr.); primer retiro del agente con política 854.132 (4,12 M instr.; 17 lecturas, 3 escrituras); retiro tras repin 11.982 (4,14 M instr.); `execute` de Mainspring 1.769.243 (887 K instr.); retiro por regla sin política 236.823 (3,07 M instr.) ⇒ la política agrega ~**1,1 M instrucciones**; control `pin()` 9.116; fallas forzadas ~10 K; Wasm de la cuenta 47.564 bytes.

### 8.3 Trustless Work — guardia por lista de hashes (10-dic)
Direcciones: cuenta Ancla con guardia `CCRQRR7JSU3AMR5XNXZU3UXLR7VXFGHGDWJ32SZCGUJHU5MZCU53ZNRV`; escrow oficial E1 `CD3F3KD65WFJDBQVTGASDDZ3OVC2PDRVAVGHCU3RAWOP2GN3LKZNSTN3`; copias L1 `CBCORTSI77QXCAOTEHLUZTULME5OB6TKH7RNYWA3U2QIPO3BGAE7ARNJ` y L2 `CAZZERN3ZRCKCZJETXOH36HP523ORZY7R3JWSLOFUV6IYS2DYABY74XN` (hash `0339e3be…`, wasm oficial más una sección custom; misma interfaz, desplegadas directo sin fábrica).

| Paso | Resultado | Tx |
|---|---|---|
| Despliegue de la cuenta con guarda | OK | [dffb2d78…](https://stellar.expert/explorer/testnet/tx/dffb2d787728155dc86dd56d3ba3903ec8111ffe9e94e0f4be75d0d4577f05f1) |
| Fondeo de la cuenta con 300 XLM de testnet | OK | [85904b23…](https://stellar.expert/explorer/testnet/tx/85904b23f69b2103b3c03dad2bbd0b48ee23ccb935355e6753d0746213730598) |
| Regla Default del agente (firmante ed25519) | OK | [2e066e69…](https://stellar.expert/explorer/testnet/tx/2e066e695dce03ac430fd19d6ddb071762e18055f0b5554d662674178e4786b4) |
| E1 oficial desplegada e inicializada por la fábrica oficial | OK | [33700a45…](https://stellar.expert/explorer/testnet/tx/33700a45495bac8def15ab7d4d186b6c97e87706d8b8ee9dbfd1208dd25d1523) |
| L1 desplegada directo + `initialize_escrow` | OK | [08834c86…](https://stellar.expert/explorer/testnet/tx/08834c86f45ffb7856bff8663f09aea57acdfd65d7490852f02a1f4184247a1c), [67cd2736…](https://stellar.expert/explorer/testnet/tx/67cd2736ffc0437fd133ec21a2f430e685c7b61d992d2d0b1e0d15574a9792f6) |
| L2 desplegada directo + `initialize_escrow` | OK | [7b5c146f…](https://stellar.expert/explorer/testnet/tx/7b5c146fd0a4433ded771ccfac8b8b3b041037a5be6f2f562813bce44defd3fc), [6dc00653…](https://stellar.expert/explorer/testnet/tx/6dc006530a7a4d9d0f9d6f4835e2896f736c609589cd84dbd83b2baa7fcf520b) |
| **Control, sin guarda:** el agente fondea la copia L1 vía la cuenta | **PASA** (la copia funciona igual que la oficial: hay exposición) | [b6c17b98…](https://stellar.expert/explorer/testnet/tx/b6c17b9840e89e46f71e4473c57afc80f9920d6b0177054d3be584a3d7c57983) |
| `set_guard([fund_escrow, approve_milestones, release_funds], [20acea48…])` por el dueño | OK | [02a4e115…](https://stellar.expert/explorer/testnet/tx/02a4e115157e3816d462874d60b644ad9afd7f14865b961917801bc463ba4812) |
| **Con guarda:** el agente fondea E1 oficial | **PASA** (50 XLM) | [3100e508…](https://stellar.expert/explorer/testnet/tx/3100e5086fd253fe8d1b76fb09e455d79a607427f36e469116285b4d43f9e228) |
| **Con guarda:** el agente fondea la copia L2 | **BLOQUEADO**: error de contrato #105 (`GuardNotAllowed`); saldo de L2 = 0 | [bdbff4eb…](https://stellar.expert/explorer/testnet/tx/bdbff4eb2b617aebadcfa1c259a47d82accc2ac709f72952536cfad36e459882) (falla on-chain, forzada) |
| **Con guarda:** la cuenta aprueba el milestone en E1 oficial (es su única aprobadora) | **PASA** (`approval_count` = 1) | [d090b574…](https://stellar.expert/explorer/testnet/tx/d090b574384496ef281914c0bd8a0de093fca02bfcf77a38d8b1465b3042d7f3) |
| **Con guarda:** la cuenta aprueba el milestone en la copia L1 (ya fondeada) | **BLOQUEADO**: #105 | [3289b11a…](https://stellar.expert/explorer/testnet/tx/3289b11adbc2670b472d08f64bdaf034c1d58962cabfe8ee1086ad3a030aa41c) (falla on-chain, forzada) |

Límites del prototipo: la copia es el wasm oficial + una sección custom (una copia maliciosa real cambiaría la lógica de `release_funds`; **no la construimos**); la regla del agente es Default y sin límites; la guardia revisa el destino directo de cada contexto; el `transfer` del token queda bajo la regla del agente; no probamos escrows que llamen a otras escrows [NO VERIFICADO]. Recursos: fondeo con guardia 4.792.824 instr. (fee 277.104); aprobación 3.876.789 instr. (fee 19.738).

### 8.4 Trustless Work — receptor fijado (10-dic, hora de Costa Rica)
Cuenta `receiver-pin-account` `CBEDSTF2YXVWM5V2MKEBXKPB36JNK7OKGDLVEYOBTW4ARN524X7LEXTR`; registro `CD2IEBJX6QK7ZUC2FSCMKXAYGNLKVQ74XAOA6AAAZA3XWOQQQCEWR4FF`; receptor (instancia Mainspring en el tag `receptor`) `CDIXJFSIH3GQMPRB2EZ2VJFSLRC5E7EU4YHKIRHZCCUVH7LZK3SOM5BY`; Spring `CABOIFJGQ4WM7Q5XIJ3IOYVGAGMQNEUPYD3EMBJX3PYB357746HJ2CCP`. El escrow se creó con la **fábrica oficial** y el wasm oficial de TW. Escrow E6 (flujo A→B pedido):

| # | Paso | Resultado | Tx |
|---|---|---|---|
| 1 | Desplegar escrow E6 con la factory oficial, approver + release_signer = cuenta C, receiver = contrato C | PASA | [`20f886711e…`](https://stellar.expert/explorer/testnet/tx/20f886711e9526da42b700605b4ec0bb0895fb75180fc4de31c8a99a66e15012) |
| 2 | Fondear (50 XLM) y aprobar hito desde la cuenta C | PASA | fund [`031ccac4bb…`](https://stellar.expert/explorer/testnet/tx/031ccac4bb25e61b48839ce1963ff799b56d9c8e53373706ab4ecf0457187c1e), approve [`53b563d7a2…`](https://stellar.expert/explorer/testnet/tx/53b563d7a2f57a7354f547e777886b48f3afefd0d2731aa9a26b932274da2ddc) |
| 3 | `release_funds` SIN pin → bloqueado on-chain, error de contrato **#107** (verificado en el diagnóstico de la tx) | PASA (bloqueo) | [`c8eee9c804…`](https://stellar.expert/explorer/testnet/tx/c8eee9c80402378f14ea3b3469f94a42ab0818691dba45911fa93d3803353bb9) |
| 4 | Fijar hash del receptor (A) | PASA | [`782803159c…`](https://stellar.expert/explorer/testnet/tx/782803159ce18edacb2e3165e601d2bc3d61f7e60656c550380cf25d823ada6b) |
| 5 | Mainspring: propose + execute tag A→B a mitad del escrow | PASA | propose [`88b76d0d5a…`](https://stellar.expert/explorer/testnet/tx/88b76d0d5adbad49bba90bf93e5ebd95c07c8387eb5b93a967486e512910973c), execute [`69b6958d38…`](https://stellar.expert/explorer/testnet/tx/69b6958d38924cee23547467a83be212755535b48b3c37d08a7c12fbcec877f4) |
| 6 | `release_funds` con la autorización original tras el cambio de código → bloqueado, error **#109** (RcvCodeChanged). Escrow conserva 50 XLM; receptor sin cambios | PASA (bloqueo) | [`2cb332440b…`](https://stellar.expert/explorer/testnet/tx/2cb332440baac9cd4887aeeb2aa221138744042eae71aee7f367c3d18e15576d) |
| 7 | Re-fijar a B (decisión explícita del dueño) | PASA | [`76f9a9060d…`](https://stellar.expert/explorer/testnet/tx/76f9a9060d0b7097b251193b3d91e76a62e8818a4ae2cd42d07ee3580dad044b) |
| 8 | `release_funds` ahora sí: receptor +498,500,000 stroops (49.85 XLM netos; fee TW 0.3%); saldo del receptor 1,994,000,000 → 2,492,500,000, escrow queda en 0 | PASA | [`9a98c3ee7d…`](https://stellar.expert/explorer/testnet/tx/9a98c3ee7d2da0ba9160f34084e4542853c25a559bd13f59f4521dd88ee341a2) |

Variante E5 (revertir el tag B→A en vez de re-fijar): bloqueo `#109` en `9628b11bd45395adb932221dfae3acb4e142ef4a51f534bfc2f26714f9d6e449` y release exitoso tras repin en `8618e51f6ddb6812bd0eba4507c32007b6b6a5650565ca6060efd00f03cee1a0`. Sin pin en E5: `c688ff2625e412d543762c2a1304965cd274bb95d945a46a0e4af5d1a8c12337` (#107). Verificación: los códigos 107 y 109 se leyeron en los eventos de diagnóstico de cada tx.

**Transparencia (decir esto si preguntan):** los primeros intentos de "tx forzada" fallaron por footprint incompleto o por tx inválida, no por el pin; **no se cuentan como evidencia**. Solo valen las listadas arriba. Para los pasos de bloqueo, la simulación normal ya falla con `Error(Auth, InvalidAction)`; el código real solo se ve con la tx forzada.

Costos: `pin_receiver` ≈ 4,2 M instr.; `release_funds` autorizado ≈ 4,9 M instr. (16 lecturas, 5 escrituras); fees de decenas de miles de stroops.

### 8.5 Estado actual de testnet
- **Flota de T-15 (10-dic-2026, 5:56 p. m. CR). Esta es la que hay que usar.** Direcciones en `deployments/testnet.json`. Cuenta `CCODBGD3RURQR7SIAA6OAOXYREG3BRNZHORSLL5BQEOD5IZTIKKT6WKO`; política `CBT2623FLWFLFBCUG4XD6L4YLLXH3W7W5AT6VN37H7YTGHV75XRM2V5O`; registro `CD5UZ3XIJXBBY5VOT2EFMSFTMTXVLMZZ2N6WSS26DADRE2SGQFH5YHOF`; verifier WebAuthn `CDEOE3YPAOQPE6Y6SXQKEL4WQUUY5PHSSPHXQ5HCEQKV2F42UM7WV26J`; Spring `CD4HOZCG5XZUOJOOVAPWBMC7MG3BXAYKPLXGWXHDTPD7SMULVRSV2BGS`; jar1 `CD7DCWX6N75HUTUWGIF4BFAVT7FAIPIHSALDDI5UCZL4PSEJRFW2YS2Y`; jar2 `CC3DSKM362B3ZOYEJHEL7HNB3RS5ZM2WBQFGUWIELZUKT3Y6EQ7MK6VO`. Hash B no está revocado. Aquí corrió el acto 3 dos veces, con #107, #109 y el release final. El receptor Mainspring del acto es `CDPJH75XLORVP6QRYBEDJZBED7ISCBBU3M6A637ZAY4MMOVFDQKQM52B`.
- **Flota de T-08 y T-14 (10-dic-2026, 5:01 p. m. CR).** Cuenta `CCF77K26K73HOSA7GKY6N2M4M7FS6FOZ32WIOGCHZESRWGTRL5Q3QUU5`; política `CDB72FHLGWLSGAK63GFF55XGFPOQJZZWRXGUDLMA4GW3Q4ZTYCET7DRR`; registro `CA5GVPUOFZDDOMDWYMNGTTU44XFFNX4HCRMV4XHFJR2IVMND63G2ILCY`; verifier `CAMSNZZHMEONOU3VDI2JSE52QWM2ZWLOP2XXUNY2N5PIE7KSCQMHX56Q`; Spring `CAIJDKBCNJR6TYPXDCASX3S7B7CQEAAMBBBOWW5N5ZSCSM4O5CF3TLQG`; jar1 `CCOL4U4VVPZP4U6Y34PHQXD4XUPK67V5K7AS5ERDADMEJFKCSDA3WI2Z`; jar2 `CAFIUD3VNGOQXJDNK4JQ7CBEUAVXF5LC2LE5KBNX2HD3XMSAMAWFZEGJ`. Ahí están el #3, el #4 y el #102. El hash B quedó revocado, así que el release final del acto 3 no puede pasar en esa flota. T-16 puede volver a desplegar antes del video.
- **Día 1, descartado (no usar):** Spring `CABOIFJGQ4WM7Q5XIJ3IOYVGAGMQNEUPYD3EMBJX3PYB357746HJ2CCP`; registro `CASC7K2DM4JJVSHVYU3J3MCYYXKQJSFDQE5QFV6J64HMZRBGDR4UWFRG`; verifier ed25519 `CAY2LIMWABNDPKGU6WUGE4RFP32ZC4YYXJZ65LEJ2XLZYVAJSYPHGJZQ`; política `CA2RRIF4WX65ZFUVPT52HUAZ5YLSOZUYR7DFROGOIUDJ7NKRXHUK2CPQ`; cuenta `CCDL7TIAH53AT2KFOHHMYCNUN4IK3KJ55GWEVYWA7KEK7JOFE4EOMLBC`; jar1 `CDX57RWZQSG4L2BBXTJOVE54UHN4N2BNVPW6D3V6IBSSYSTNH2PEFUIT`; jar2 `CAM66EOK2VT4VIUYRNLTVIHUBT6UZFSRYNRRDOS7NFSBLGJZ6T7CZ7PS`. El tag "tipjar" apunta a B y B está revocado; jar2 quedó pineada a B con `pin()`; la cuenta tiene las reglas 0 (dueño), 1 (agente + code_pin=B) y 2 ("agent-any", sin política) y el pin de cuenta jar1→B.
- **TW:** direcciones en 8.3 y 8.4. Quedan escrows de prueba (E, E3, E4, E5, E6; E3 y E4 se consumieron en experimentos fallidos de forzado).
- Testnet: la página oficial dice "There are no more resets scheduled for 2026" (verificado 8-dic). El **estado de prueba es desechable**. El primer despliegue limpio ya está (T-08, arriba). ChatGPT o Claude chat lo valida (T-09). T-16 puede reemplazarlo antes del video.
- Archivos de estado del probe (`state.json`, `tw-state.json`) están en la carpeta de pruebas; **las llaves están en `ancla-probe/keys/` y NO se tocan ni se muestran**.

---

## 8.6 Reparto de roles entre IAs (decisión de Esteban, 10-dic-2026, 1:51 p. m. hora de CR)
El detalle tarea por tarea está en `AGENTS.md`. Resumen:
- **Cursor** (modo agente, con acceso a la terminal de la compu de Esteban) es dueño de **todo el montaje/infraestructura**: crear el repo local privado y su estructura; generar las llaves de testnet con `stellar keys generate --network testnet` (fondeo con Friendbot; las lee del keystore de stellar; nunca muestra secretos); deploys de contratos a testnet y **redeploy limpio**; scripts de setup; variables de entorno; proyecto y deploy en **Vercel** vía Vercel CLI (Esteban solo aprueba `vercel login` una vez). Además conserva la **UI y el cliente passkey**.
- **Claude Code** queda enfocado en **código de contratos Rust/Soroban, tests y scripts de los actos de la demo**. Escribe los scripts; **Cursor los ejecuta/despliega**.
- **Validación independiente:** **ChatGPT o Claude chat** revisan los enlaces de stellar.expert/tx que reporte Cursor (y `EVIDENCIA.md`). Es lo más práctico: no necesita terminal ni llaves, y los enlaces de testnet son públicos. **Revisión adversarial de la gobernanza** y **verificación de afirmaciones** del README/pitch: **ChatGPT**. **Auditoría final de secretos/privacidad:** **Cursor** (gitleaks o similar) + checklist manual de Esteban.
- **Grok Bot:** **consultor opcional a demanda**; Esteban ya no lo usa dentro del flujo. Armó el paquete semilla (T-01, ✅ hecho el 10-dic); Esteban lo copia al repo.
- **Claude (chat):** README, deck, guion. **ChatGPT:** revisión crítica tipo jurado. **Esteban:** decisiones, passkey real, grabar el video, aprobar `vercel login` una vez, entrega.
- **Base de datos:** **Ancla no necesita base de datos**; el estado vive **on-chain**. No se agrega una sin justificación y sin aprobación de Esteban.
- **Vercel:** el deploy deja una URL pública; recomendación de hacerlo en los últimos días o usar Deployment Protection en previews. Esteban dijo que no le preocupa tanto la exposición ("es una hacka"): es una recomendación, **no un bloqueo**.

---

## 9. Plan día por día hasta la entrega (hoy es jueves 10-dic-2026)

Convención: "Día N" del plan ≠ día del mes. El día 1 fue el 10-dic. Las tareas T-xx, con responsable, pasos, comandos y criterio de aceptación, están en `AGENTS.md`. Todo lo de esta sección es 🟡 PROPUESTA salvo el día 1.

| Fecha | Día | Objetivo | Tareas | Criterio de salida del día |
|---|---|---|---|---|
| **Jue 10-dic** (tarde) | 1 ✅ + preparación | Día 1 hecho. Preparar repo y traspaso | T-00, T-01 | Decisiones contestadas por Esteban (el repo local privado lo crea Cursor en T-02); paquete semilla `ancla-seed.zip` ✅ hecho (Grok Bot) y copiado al repo por Esteban; decisiones D-1…D-8 contestadas o con default |
| **Vie 11-dic** | 2 | Repo propio compila; cuenta consolidada con tests locales; **signer passkey/WebAuthn**; `valid_until` en la regla del agente; **redeploy limpio** | T-02 (Cursor), T-02b, T-03, T-04, T-05, T-06, T-07, T-26 (Cursor), T-08 (Cursor ejecuta), T-09 (Grok Bot valida) | Un script despliega todo desde cero en testnet; una tx de agente se autoriza con un passkey real (o, si el navegador no está disponible aún, con firma WebAuthn de prueba verificada por el verifier on-chain); tests locales verdes |
| **Sáb 12-dic** | 3 | **Gobernanza asimétrica de revocación** + eventos; tests de ataque | T-10, T-11, T-12 | Autorrevocación del publicador, suspensión 1-de-N con vencimiento y revocación M-de-N funcionan en tests locales y en testnet; informe de revisión adversarial |
| **Dom 13-dic** | 4 | **UI + guiones de demo**: actos 1–3 reproducibles por CLI y por UI | T-13, T-14, T-15 | La UI muestra "firma pendiente → upgrade → bloqueada → repin consciente" y el acto TW; el CLI repite los actos sin intervención |
| **Lun 14-dic** | 4b = **CORTE INTERNO** | Ensayo end-to-end completo sobre un redeploy limpio; congelar funcionalidad | T-16 (redeploy: Cursor), T-17 (validación: ChatGPT o Claude chat) | Demo completa grabable en testnet (permiso → A→B → bloqueo → repin → revocación → bypass cerrado → TW receptor fijado). **Si no corre end-to-end: aplicar criterio de abandono (sección 12)** |
| **Mar 15-dic** | 5 | README, deck, guion, límites conocidos | T-18, T-19, T-20 | README en inglés (+ español) revisado; deck de ≤10 diapositivas; guion cronometrado |
| **Mié 16-dic** | 5b | Revisión crítica externa y video v1 | T-21, T-22 | Lista de objeciones respondidas; video v1 grabado |
| **Jue 17 – vie 18-dic** | Buffer | Arreglos, video final, ensayo de entrega, verificar cuentas | T-23, T-24, T-27 (Vercel, Cursor) | Checklist de entrega en verde (excepto el paso público) |
| **Sáb 19-dic** | Entrega | **Hacer público el repo y enviar** (con aprobación explícita de Esteban) | T-25 | Envío confirmado en Passport; captura guardada |
| **Dom 20-dic** | Reserva | Solo emergencias. **Cierre 8:59 p. m. (hora de Costa Rica)** | — | — |

Stretch (solo si el 14-dic está en verde y sobran horas; ver `AGENTS.md` S-01 a S-04): cobertura de sub-llamadas, despliegue en mainnet, integración con smart-account-kit/passkey-kit, canario.

---

## 10. Guion de demo (actos), pitch y respuestas

### 10.1 Pitch de 30 segundos 🟡
"En Stellar, desde el protocolo 28, el código que corre un contrato puede cambiar sin que su dirección cambie: una flota de contratos sigue una etiqueta que controla su dueño. Pero una firma de Soroban no incluye el código del contrato al que llama. Entonces un permiso que le diste a un agente sigue valiendo aunque el contrato ya sea otro. Ancla es una cuenta inteligente de OpenZeppelin con passkey que fija el código de los contratos con los que opera y lo verifica dentro de la propia autenticación. Si el código cambió o fue revocado, la transacción falla on-chain. Y lo mostramos con Mainspring y con un escrow oficial de Trustless Work."

### 10.2 Demo de 3 a 4 minutos (🟡 propuesta; la duración máxima del video exigida **no está verificada**)
- **Acto 0 — Preparación (20 s):** cuenta Ancla con passkey; regla de agente con vencimiento (`valid_until`); un pin al código A del "tipjar".
- **Acto 1 — Upgrade silencioso (60 s):** el agente opera con A. Mainspring cambia el tag a B (`propose` + `execute`); mostrar que **no hay evento de sistema** `executable_update`. La **misma autorización/regla** falla on-chain (`#3 CodeChanged`) sin firmar nada nuevo. El usuario revisa B y **re-fija con su passkey**; el agente vuelve a operar.
- **Acto 2 — Revocación y bypass cerrado (60 s):** se revoca B en el registro; el retiro falla con `#4` (política). Se muestra la regla alterna "agent-any" que evita la política y **se cierra con el pin de cuenta** (`#102`). (Opcional: la suspensión 1-de-N y la auto-revocación del publicador, si el Día 3 se completa.)
- **Acto 3 — Trustless Work (60 s):** escrow oficial creado con la fábrica de TW; approver y release_signer = la cuenta Ancla; receiver = instancia Mainspring. `pin_receiver` tras fondear. Mainspring cambia el código del receptor: `release_funds` **bloqueado** (`#109`). Re-fijar → release exitoso (en la prueba: 50 XLM menos 0,3 % = 49,85 XLM para el receptor).
- **Cierre (20 s):** costo (~1,1 M instrucciones extra por política), límites honestos y el mensaje: "la cuenta confía en (dirección, código)".

### 10.3 Preguntas difíciles del jurado y respuestas honestas

| Pregunta | Respuesta (sin inventar) |
|---|---|
| **"¿Mainspring ya no hace esto?"** | No. Mainspring protege al **operador**: timelock, pin por instancia y rollback de un paso. No tiene lista de revocados, no bloquea downgrades (lo probamos: tras v2, `propose(v1)` se acepta) y no puede forzar nada del lado de la cuenta que ya dio permisos. Ancla es el lado de la cuenta y **usa a Mainspring como dueño real de la flota** en la demo. Son complementarios |
| **"¿CAP-68 ya lo decía?"** | Sí: el concepto de fijar implementaciones está en CAP-68. Lo que aportamos es la implementación como cuenta/política OZ, el registro de revocación on-chain y su composición con CAP-85 y con escrows reales |
| **"Nadie usa receptores contrato en TW."** | Es posible. En la evidencia que revisamos, los contratos aparecen como approver/release_signer/platform/resolver en testnet y los receivers eran cuentas G; en mainnet no revisamos [NO VERIFICADO]. El acto de TW es una **capa opcional del lado del pagador** (vaults, agentes, DAOs con receptor actualizable) y TW queda intacto: la fábrica oficial acepta una cuenta C como aprobadora, liberadora y receptora (probado). Además, el primer ángulo (solo fondear escrows con código oficial) sirve con receptores G normales |
| **"¿Un hash no cubre estado ni dependencias?"** | Correcto, y lo decimos en el README (dmkozh lo escribió en #1969). Ancla reduce una clase de riesgo (cambio de código del destino directo) y lo complementa con revocación; no es una garantía total |
| **"¿Por qué un registro on-chain y no la lista del SDK?"** | passkey-kit ya mantiene 4 hashes vulnerables de mainnet como constante off-chain: demuestra la necesidad. On-chain lo puede consultar cualquier cuenta o contrato en el punto de uso, sin depender de que el cliente esté actualizado |
| **"¿Quién gobierna el registro? ¿No es centralizado?"** | 🟡 Diseño propuesto: autorrevocación del publicador (acotada a su propio hash), suspensión 1-de-N con vencimiento y revocación permanente M-de-N. Cada cuenta elige **qué registro y qué publicador** consulta. Límite: protege a quien consulta |
| **"¿Y si el contrato llama a otros contratos?"** | Hoy se valida el destino **directo** de cada contexto; las sub-llamadas con `require_auth` anidado **no están cubiertas** [NO VERIFICADO si se pueden cubrir]. Está documentado como límite |
| **"¿Qué pasa si el tag se cambia en la misma tx?"** | En prueba local: llamada → cambio → llamada = A y luego B; el chequeo ocurre al autorizar, con el código resuelto en ese momento. No confirmado en testnet [NO VERIFICADO] |
| **"¿Costo?"** | ~1,1 M de instrucciones extra por la política; el límite de testnet por tx es 400 M |
| **"¿Impacto en LatAm?"** | Honestamente es **indirecto**: seguridad de wallets y agentes de pago. Argumento 🟡: wallets con passkey y escrows para pagos entre personas/negocios de la región se benefician de una cuenta que no se deja cambiar el código del destino. No afirmar nada cuantitativo |
| **"¿Qué diferencia hay con ReleaseProof/UpgradeTrace?"** | Ellos observan o gobiernan el upgrade (lado operador u off-chain). Ancla hace cumplir la decisión **en la cuenta del usuario, on-chain, después del upgrade** |
| **"¿Es seguro? ¿Auditado?"** | No. Es un prototipo de hackathon sin auditar; dependemos de OZ 0.8.0 y de Mainspring v0.1 sin auditar |

---

## 11. Riesgos abiertos y qué NO prometer

### 11.1 Riesgos técnicos abiertos
1. **Sub-llamadas:** el pin solo cubre el destino directo de cada contexto de auth. [NO VERIFICADO] si llega a `require_auth` anidados.
2. **Dependencias del receptor/destino:** el hash no cubre lo que el destino llama ni su estado.
3. **Archivado/TTL:** el registro y los pins deben vivir en `persistent`/`instance`; el registro usa `extend_ttl` de 3.000.000 ledgers: hay que **mantenerlo vivo** (y el TTL de Mainspring es de ~3,1 M ledgers). El archivado real no se probó en testnet.
4. **Crecimiento del mapa de pins en `instance`** (cuenta): un mapa grande engorda la instancia y su lectura en cada `__check_auth`.
5. **Passkey en `__check_auth`:** el costo de verificar WebAuthn (secp256r1) más los chequeos de Ancla **no está medido**; podría acercarse a límites de CPU. Medirlo el Día 2.
6. **Pin de receptor tras fondear:** hay una ventana en la que el escrow ya está fondeado y sin pin (el release está bloqueado con #107, no abierto, pero el usuario debe pinear).
7. **Riesgo de cadena de suministro:** Mainspring v0.1 y OZ 0.8.0 pueden cambiar; **fijar commits exactos**.
8. **Riesgo de demo:** depender de testnet y de friendbot; hay que tener un video grabado como respaldo.
9. **Rollback = downgrade:** un rollback de Mainspring cambia el hash y también se bloquea hasta re-fijar (es el comportamiento buscado, pero hay que explicarlo).
10. **Registro de revocación con admin único (v0):** hasta que exista la gobernanza (Día 3), la revocación es de una sola llave.

### 11.2 Qué NO prometer (ni en README, ni en deck, ni en video)
- No decir "protege contra cualquier upgrade malicioso": solo el código del destino directo.
- No decir "encontramos una vulnerabilidad en Stellar/TW/Mainspring": no es así; es un hueco de **diseño** ya debatido.
- No decir "TW es vulnerable a escrows falsas": su fábrica las impide; el riesgo es de direcciones externas y está **acotado, sin incidente documentado**.
- No decir "auditado", "listo para producción" ni "en mainnet" (a menos que se haga y se pruebe, S-02).
- No dar probabilidades de ganar ni "el jurado va a…".
- No citar la rúbrica de 25/25/25/25 como oficial.
- No decir "la lista de herramientas del bonus incluye X" como hecho: no se pudo leer [NO VERIFICADO].
- No presentar fallos forzados inválidos como evidencia.

---

## 12. Criterios de abandono y decisión

- **11-dic (fin del día), criterio original:** "si la política no puede leer `executable()` en `enforce` y el guard wrapper tampoco cierra el bypass → abandonar y volver a Pergamino V3". **Superado el 10-dic** (la política lo lee, el bypass se cierra a nivel de cuenta).
- **14-dic (corte):** si no corre en testnet la demo de punta a punta (permiso vigente → cambio A→B → misma regla bloqueada → re-fijar → hash revocado bloqueado) → **abandonar y volver a Pergamino V3** (diseño en `pergamino-v3.md`). [DECIDE ESTEBAN al llegar el corte]
- **Retorno por Día 2:** si el signer passkey no se logra el 11-dic, **no abandonar**; degradar a firma ed25519 + passkey como stretch (pero ver riesgo de bonus en la sección 7) y avisar a Esteban.
- La sonda canario ("revocación por prueba de exploit") queda fuera salvo que todo esté verde el 16-dic.

---

## 13. Puntaje honesto de Grok Bot

⚠️ Rúbrica **no oficial** (la de Tellus Ideatón Chile 2025 como referencia; esta edición no publicó rúbrica). Opinión editorial, **no probabilidad de ganar**.

| Criterio | Nota | Comentario |
|---|---|---|
| Innovación | 6,5 | Concepto previsto en CAP-68; implementación y registro nuevos; Mainspring ya ocupa el lado operador |
| Impacto en LatAm | 3,5 | Indirecto: wallets y agentes en general |
| Uso de Stellar | 8 | CAP-85 + CAP-68 + política OZ en `__check_auth` + passkeys + TW |
| Prototipo y demo | 7 | Lo crítico ya pasa en testnet; falta UI, passkey real y redeploy limpio |
| **Global** | **≈6,6** | Pergamino V3 ≈6,5: empate técnico. Ancla gana con un juez de SDF/OZ y pierde en LatAm y en voto de comunidad |

**Qué lo subiría (🟡, sin cuantificar):** (a) signer passkey funcionando con UI real; (b) demo limpia, reproducible con un comando, con video; (c) registro con gobernanza asimétrica funcionando; (d) acto TW pulido, bien explicado, sin atacar a TW; (e) README con límites honestos y tests; (f) un ángulo LatAm creíble y sin inventar cifras; (g) opcional: demo en mainnet (el 1.º de Find Your Way, Local402, estaba en mainnet), con aprobación y fondos de Esteban.
**Qué lo bajaría:** una demo que falle en vivo; afirmaciones infladas; presentar la mutabilidad oculta como descubrimiento; que Mainspring (o un competidor) publique la capa de cuenta antes.

---

## 14. Decisiones que Esteban debe confirmar

Defaults propuestos (si Esteban no contesta, los agentes usan el default y lo registran en `docs/DECISIONES.md`).

| ID | Decisión | Default propuesto |
|---|---|---|
| D-1 | ¿El repo de trabajo se queda público? | **Decidido el 10-dic-2026, 3:18 p. m. CR: sí, https://github.com/Psybre/Ancla.git se queda público.** Identidad de commits: Psybre. No usar el nombre de la organización ZEEKCR ni el nombre real de Esteban. |
| D-2 | ¿Confirmaste que quedaste inscrito en la hackathon y en Passport? | **Decidido el 10-dic-2026, 3:22 p. m. CR: sí.** Inscripción en Build Your Bridge y perfil de Stellar Passport, confirmados por Esteban. |
| D-3 | Idioma del README y deck | Inglés como principal (jurado SDF/OZ), con resumen en español (Stellar Chile) |
| D-4 | Modelo de gobernanza del registro (sección 4.8) | La propuesta de la sección 4.8 |
| D-5 | ¿Se hace stretch en mainnet (S-02)? Implica XLM real y riesgo | No, salvo que el 14-dic esté en verde |
| D-6 | Nombre público del proyecto | "Ancla" (verificar que no choque con otro proyecto del evento [NO VERIFICADO]) |
| D-7 | Licencia del repo | **Decidido el 10-dic-2026, 3:24 p. m. CR: MIT** para el código de Ancla (aviso a nombre de Psybre). Mainspring en `reference/poc/` sigue en Apache-2.0. |
| D-8 | ¿Qué IAs tienen acceso a qué máquina? Las llaves de testnet nunca se comparten por chat | **Cursor** genera las llaves de testnet en la compu de Esteban (keystore de stellar, Friendbot) y es dueño de la infra; las demás IAs **no tocan llaves**: si una tarea necesita una tx firmada en testnet, la ejecuta Cursor |

---

## 15. Reglas del proyecto (obligatorias)

1. **Repo de trabajo público.** Esteban decidió el 10-dic-2026, 3:18 p. m. hora de CR, que https://github.com/Psybre/Ancla.git se queda público, aunque contiene estrategia y nombres de organizaciones. Push a ese repo está permitido. Nada de otros repos, gists, posts ni issues.
2. **No vincular** a Esteban, ZEEK ni Dev3pack con este proyecto antes de la entrega (ni en commits públicos, ni en perfiles, ni en el README previo a la entrega). Ver D-1.
3. **Llaves privadas: nunca imprimirlas, pegarlas en chats, commitearlas ni mostrarlas.** Carpetas **no tocar / no mostrar**: `ancla-probe/keys/` y `plazo-poc/rewind/keys/` (en la caja de Grok Bot). **Confirmación de Esteban (10-dic, 3:00 p. m. hora de CR): todo lo de llaves, secretos, identidades de stellar, fondeo y variables de entorno es de Cursor.** Cursor genera **llaves nuevas** de testnet (fondeo **solo con Friendbot**) y hace el redeploy limpio; **las llaves de las pruebas de Grok Bot no se reutilizan ni se transfieren**. Ninguna otra IA tiene tareas que toquen llaves.
4. **No contactar a nadie** (organizadores, jurado, autores de Mainspring, TW, OZ, etc.) ni publicar sin aprobación explícita de Esteban.
5. Búsquedas web: **solo genéricas**; no pegar diseño ni código privado en buscadores ni en foros.
6. **No inventar** datos, citas, enlaces, números ni probabilidades. Lo no confirmado se marca [NO VERIFICADO].
7. Horas siempre en America/Costa_Rica (UTC-6) y con la etiqueta de zona.
8. Cuando algo falle o haya una decisión de dueño: parar y avisar (ver `AGENTS.md`).

---

## 16. Glosario mínimo
- **CAP-85:** propuesta de Stellar que permite "referencias ejecutables" (tags) para instancias de contrato.
- **Tag / referencia externa:** entrada que apunta a un hash de Wasm; la controla un contrato dueño (Mainspring).
- **Spring:** contrato dueño de Mainspring.
- **Pin:** fijar el hash de código esperado de un destino. En Mainspring, `pin()` convierte una instancia a hash directo; en Ancla, un pin es un hash guardado en la cuenta/política para comparar.
- **Smart account OZ:** cuenta Soroban de OpenZeppelin con reglas de contexto, firmantes y políticas; la autenticación ocurre en `__check_auth`.
- **Regla de contexto:** unidad de OZ que define quién puede autorizar qué (Default, CallContract(addr), CreateContract) con signers, políticas y `valid_until`.
- **Política (policy):** contrato que se ejecuta en `enforce` para una regla.
- **Verifier:** contrato que verifica firmas externas (ed25519, WebAuthn).
- **Escrow TW:** contrato de custodia de Trustless Work con roles (approver, service provider, release signer, receiver, dispute resolver, platform) y milestones.
- **Registro de revocación:** contrato con hashes de Wasm marcados como no seguros.
- **Footprint:** conjunto de entradas de ledger que una tx puede leer/escribir.
- **stroop:** 1 XLM = 10.000.000 stroops.

## 17. Mapa de archivos de referencia (en la caja de Grok Bot, carpeta `/workspace/hackathon-db/`)
- `ancla-plan/PLAN.md` (este) y `ancla-plan/AGENTS.md`.
- `ancla-v2-verificacion.md`: verificación de afirmaciones de dos IAs, competencia, nota 6,6 y criterios de abandono.
- `ancla-probe/dia1-testnet.md`, `trustless-work.md`, `tw-receptor-fijado.md`: informes de testnet.
- `ancla-probe/src/oz/examples/ancla/{revocation-registry,code-pin-policy,pinned-account,code-guard-account,receiver-pin-account}`: contratos del prototipo.
- `ancla-probe/js/`: scripts de testnet (ver `AGENTS.md`). `ancla-probe/txlog.jsonl`: bitácora.
- `ancla-probe/ancla_probe.rs`: pruebas locales contra Mainspring (p1–p6).
- `build-your-bridge-top5.md`: datos de la hackathon, patrones de ganadores y dependencias verificadas.
- `pergamino-v3.md`: plan de respaldo.
