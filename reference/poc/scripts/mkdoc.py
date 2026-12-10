import json
t=json.load(open('tw-state.json')); c=t['c']; x=t['tx']; r=t['t']; q=t['q1']
B='https://stellar.expert/explorer/testnet/tx/'
def L(h): return f"[{h[:8]}…]({B}{h})"
def H(k):
    v=x[k]; return v if isinstance(v,str) else v['hash']
def R(k): return r[k]['res']['res']
md=f"""# Ancla × Trustless Work: verificación y prototipo (10 dic 2026, hora de Costa Rica)

Nada se publicó. Todo corrió en testnet con llaves nuevas fondeadas por friendbot. Las fuentes de TW que usé están clonadas en `tw-src/` (solo lectura). Los scripts están en `js/tw*.mjs` y el estado en `tw-state.json`.

## Veredicto corto
- **El repo que clonaste (commit `ec41825`, 18 nov, rama por defecto) ya no es lo que TW tiene desplegado.** Las fábricas de testnet y mainnet son de las ramas `*-v2-cctp`. Guardan un `ApprovedWasmHash` en el constructor y `tw_new_*_escrow` **rechaza cualquier otro hash**. Lo simulé en testnet con 6 fábricas y todas rechazan un hash ajeno. **Una escrow de aspecto TW no se puede fabricar a través de la fábrica oficial.**
- **Sigue siendo posible fuera de la fábrica.** Cualquiera puede desplegar un wasm modificado con la misma interfaz, y su dirección no dice nada. El visor oficial de TW decide "escrow válida" **solo por la forma del storage**, no por el hash ni por la fábrica de origen (leído en el código, sin probar la UI).
- **El prototipo funciona.** Una cuenta Ancla con una guarda por hash fondea y aprueba una escrow oficial de TW, y es bloqueada con el error #105 contra una copia con código distinto, sin registrar ninguna dirección de antemano.
- **Mi opinión (detalle al final):** sirve como escenario de demo y como segundo bonus *natural*, pero **no** como tesis central. Es más modesto que el caso Mainspring, porque las escrow de TW son inmutables. Y TW ya aplica la misma idea (lista de hashes aprobados) en su indexer y en su fábrica, así que hay que presentarlo como "llevar su lista a la firma, on-chain", no como un hueco en TW.

## 1. Fábrica oficial, hashes y si acepta un `wasm_hash` arbitrario
Fuentes: `docs/CCTP_INTEGRATION.md` §9 del repo `trustlesswork-viewer`, y lectura on-chain del storage de cada fábrica (`DataKey::ApprovedWasmHash` y `DataKey::Admin`, persistent).

**Testnet:**

| Fábrica | Tipo | Hash aprobado en storage (= wasm de la propia fábrica) |
|---|---|---|
| `CD4UZWN7MRMW7B6C74F6ES4YMKTZGGN6UBRSDCA5QKNQSRZYS6EPTZEQ` | single, actual (8 dic) | `20acea4875ad1fa39b538e922f2561b5df7685cafe871958e87693e6d259b9c3` |
| `CCDDHX3DIEMW7LPXYSJ5QDNCRDGH7POPWT5FTKJY65KUMT5IYJUKNG4W` | multi, actual (8 dic) | `e0cfb835862c4bef48e4f308b08d2a4b2fcd163a4ceb6c6e692b9afa604a65bf` |
| `CADN2NT4FJ6JSFBFLCRJ7KMXNLQFHLZE2KED2DXUOPO5L5ZSSH42XD3H` | single, 26 nov | `06c502e3821749576526013f479a202e03a0f4f827e30db91e6c3b4d0d8e66ae` |
| `CB3KMVI5ZB72YFCBFL2XCDAFNJWZUCSMFN56LMDQPFWD3T7DCW7C4NNA` | multi, 26 nov | `fbf8d3b734469893e804539cf15f544d2dd2af4585b7f783428807a290c03707` |
| `CAQUNA2YWNNYFWA4IRUXVZNZ64RARQV5UK3MSQLWIEUF6V7XTITMSOXR` | single, 18 nov | `28b9c93555699feb29a4170ff02eee7212aa1fed45e7a3f41b189024c72be243` |
| `CCU3ZMVBVOVM3JDOD7GKVI5EZ72BK7LG5H4CPCRDFL3DYWFFIAKBYF4X` | multi, 18 nov | `9539d85456a010bed9f79b069d9ec0adaeab959f9bc3d96c5e973892fbdf1597` |

**Mainnet** (lectura de solo lectura vía RPC público; coincide con lo documentado por TW):

| Fábrica | Tipo | Hash aprobado |
|---|---|---|
| `CCSUCH5ZPGLS4Q7VQR7LONZWAHUVE54T4FHQR2OJNWQNPY3IX72RJR4B` | single | `48cc3fae079fe0c959fd6049539c87737bdccace368f2f910988d443624b3deb` |
| `CBXE3I7Y2SNTKIAXRZHHMHKT7HARXU4GQ4VGEYUXAKIOA5P2HNYB6CBT` | multi | `4cb1fd3e443dbdfca99299dfad1529a56e97f5c39da62381a39202bdef6f4a26` |

El `Admin` de las fábricas de mainnet y de las dos de 26 nov es `GBPUACN7…2AMUB`. Las demás tienen `GBMNOZ3Y…WEO6F`.

**¿Acepta un `wasm_hash` arbitrario?** No, en ninguna de las 6 de testnet. Simulé `tw_new_*_escrow` con un hash ajeno (el wasm del tipjar en las 6 fábricas, y mi copia modificada en la single actual) con constructor e `init_fn` válidos para ese wasm. Todas devolvieron `Error(Contract, #29)` en single y `#28` en multi, que es `OnlyAdminAddressExecuteThisFunction`, el error que usa el contrato cuando `wasm_hash != approved_wasm_hash`. Con el hash oficial, la misma simulación pasa (`tw-factory-sim.json` y `tw-state.json`, clave `q1`):
- copia con hash distinto: `{q['lookalikeHash']['sim']}` ({q['lookalikeHash']['msg']})
- hash oficial: `{q['officialHash']['sim']}`

Código fuente (rama `single-release-main-v2-cctp`, commit `fbbf913`, 4 dic): `contract.rs` líneas 36-60. `initialize_escrow` borra `Admin` y `ApprovedWasmHash` al terminar. La rama por defecto que clonaste no tiene este chequeo y es la que acepta el `wasm_hash` de quien llama.

**Dos hallazgos menores:**
- La documentación del visor trae el hash de la multi actual con un error de tipeo: `…6c6e608b9afa…` en el doc contra `…6c6e692b9afa…` on-chain. `stellar contract fetch` con el hash del doc dice "Contract Code not found". Conclusión de diseño: **leer el hash del storage de la fábrica, nunca copiarlo de un doc.**
- Las escrow oficiales no tienen función de upgrade, así que el hash de una escrow no cambia. Esto afecta el ángulo del pitch.

## 2. ¿TW verifica la legitimidad? ¿Es realista una escrow falsa?
- **Indexer de TW** (`trustlesswork-indexer-go`, commit del 2 dic): reconoce una escrow solo si su hash está en `ESCROW_APPROVED_WASM_HASHES`. Una escrow con otro hash es "invisible: cero envelopes, cero logs" (`CLAUDE.md`, `docs/control-plane.md`). El listado de su dApp y de su API por rol ya aplica la idea. **Ojo:** la lista por defecto del `docker-compose.yml` son 4 hashes y no incluye los de las fábricas CCTP; la lista real de producción no es pública [NO VERIFICADO].
- **Visor** (`trustlesswork-viewer`, commit `f58408f`, 9 dic): `isValidEscrowMap` en `src/lib/resolve-escrow.ts` acepta cualquier contrato cuyo storage tenga roles con dirección y (milestones o título o monto). El hash solo se lee para clasificar capacidades CCTP (`unknown` si no está en su lista). No hay verificación de fábrica ni de hash. [Lo leí en el código; no probé la UI.]
- **SDK/API:** el SDK JS solo trae un código de error `INCOMPATIBLE_ESCROW_WASM_HASH`. El flujo de la API siempre pasa por la fábrica, que es segura. Las páginas de docs (docs.trustlesswork.com) no publican direcciones de fábrica ni hashes (lo confirmé con su endpoint de preguntas); salen de los repos.
- **Realismo de la amenaza:**
  - Si el usuario crea y paga todo dentro del flujo de TW (API, dApp, fábrica), no hay amenaza.
  - Hay exposición real cuando una dirección `C…` llega **fuera de la plataforma** (chat, correo, un agente, otra app) y el pagador confía en que "se ve como escrow de TW". El visor oficial la mostraría como válida.
  - Existen escrows con forma TW fuera de la fábrica: en una muestra de 10 contratos recientes que emiten `tw_init` en testnet, 8 usan el hash `e04b78f5…`, desplegados directo con `CreateContractV2` por 8 cuentas distintas, y ese hash no está en ninguna lista de TW que encontré. Puede ser material de talleres o pruebas de TW (su descripción dice "Practice deployment"), así que lo cuento solo como prueba de que existen fuera de la fábrica, no como ataque [NO VERIFICADO el origen].
  - **Conclusión honesta:** amenaza plausible pero **acotada**; no hay un incidente documentado.

## 3. Prototipo en testnet
Contrato nuevo: `src/oz/examples/ancla/code-guard-account` (cuenta OZ con una **guarda** a nivel de cuenta, unas 30 líneas sobre `pinned-account`). `set_guard(fns, allowed_hashes)`: en `__check_auth`, cualquier contexto que llame a una función guardada (`fund_escrow`, `approve_milestones`, `release_funds`) en **cualquier** contrato exige que el hash resuelto del destino esté en la lista permitida y no esté revocado en el registro. No hay que registrar direcciones de antemano, y aplica sea cual sea la regla que escoja el firmante.

Direcciones:
- Cuenta Ancla: `{c['acct']}`
- E1 (oficial, desplegada por la fábrica `CD4UZWN7…`, hash `20acea48…`): `{c['E1']}`
- L1 y L2 (copias, hash `0339e3be…`, wasm oficial más una sección custom: misma interfaz y mismo comportamiento), desplegadas directo sin fábrica: `{c['L1']}` y `{c['L2']}`

| Paso | Resultado | Tx |
|---|---|---|
| Despliegue de la cuenta con guarda | OK | {L(H('deploy_account'))} |
| Fondeo de la cuenta con 300 XLM de testnet | OK | {L(H('fund_account'))} |
| Regla Default del agente (firmante ed25519) | OK | {L(H('add_agent_rule'))} |
| E1 oficial desplegada e inicializada por la fábrica oficial | OK | {L(H('deploy_E1_official_via_factory'))} |
| L1 desplegada directo + `initialize_escrow` | OK | {L(H('deploy_L1_lookalike_direct'))}, {L(H('init_L1'))} |
| L2 desplegada directo + `initialize_escrow` | OK | {L(H('deploy_L2_lookalike_direct'))}, {L(H('init_L2'))} |
| **Control, sin guarda:** el agente fondea la copia L1 vía la cuenta | **PASA** (la copia funciona igual que la oficial: hay exposición) | {L(r['C0_control_L1_fund_noguard']['res']['hash'])} |
| `set_guard([fund_escrow, approve_milestones, release_funds], [20acea48…])` por el dueño | OK | {L(r['T1_set_guard']['res']['hash'])} |
| **Con guarda:** el agente fondea E1 oficial | **PASA** (50 XLM) | {L(r['T2_fund_E1_official']['res']['hash'])} |
| **Con guarda:** el agente fondea la copia L2 | **BLOQUEADO**: error de contrato #105 (`GuardNotAllowed`); saldo de L2 = 0 | {L(r['T3_fund_L2_lookalike']['res']['forced']['hash'])} (falla on-chain, forzada) |
| **Con guarda:** la cuenta aprueba el milestone en E1 oficial (es su única aprobadora) | **PASA** (`approval_count` = 1) | {L(r['T4_approve_E1_official']['res']['hash'])} |
| **Con guarda:** la cuenta aprueba el milestone en la copia L1 (ya fondeada) | **BLOQUEADO**: #105 | {L(r['T5_approve_L1_lookalike']['res']['forced']['hash'])} (falla on-chain, forzada) |

Cómo se forzaron las fallas: igual que en el día 1. La simulación con la firma real falla (`Error(Auth, InvalidAction)`), así que reenvié la tx con el footprint de la simulación de grabación. Los eventos de diagnóstico de ambas muestran `contractCode: 105` seguido de `failed account authentication` (script `js/diag2.mjs`).

Recursos (fee en stroops):
- Fondeo con guarda (cuenta → escrow oficial): {R('T2_fund_E1_official')['instructions']:,} instrucciones, fee {r['T2_fund_E1_official']['res']['fee']}.
- Aprobación con guarda: {R('T4_approve_E1_official')['instructions']:,} instrucciones, fee {r['T4_approve_E1_official']['res']['fee']}.
- El fondeo trae 2 contextos de auth (`fund_escrow` y el `transfer` interno del token), y el firmante entrega un id de regla por contexto.

Límites del prototipo (honestos):
- La copia es el wasm oficial más una sección custom. Prueba que **cualquier diferencia de bytes** se bloquea; una copia maliciosa real cambiaría la lógica de `release_funds`. No la construí.
- La regla del agente es Default y sin límites. En producto habría que combinarla con la política de límite de gasto de OZ y con reglas `CallContract`. Lo que demuestra el prototipo es solo la guarda por hash.
- La guarda revisa el destino directo de cada contexto de las funciones guardadas. El `transfer` del token queda bajo la regla del agente. [NO VERIFICADO] qué pasa con escrows que llamen a otras escrows.
- El registro de revocaciones es el del día 1. La revocación ya se probó allí (error #4 y #102); aquí no revoqué el hash oficial.

## 4. Veredicto: ¿aporta valor o es forzado?
**A favor:**
- Es un escenario de demo muy fácil de entender: "un agente paga y aprueba escrows, y solo si el código es el oficial de TW". En video se ve bien: la copia pasa sin la guarda y se bloquea con ella.
- Encaja con el discurso público de TW sobre pagos de agentes. Su repo `agentic-escrow-research` dice que un límite de gasto limita cuánto y la escrow limita cuándo; Ancla agrega "y contra qué código". Sus notas también proponen contratos como roles de la escrow.
- Usa de verdad una herramienta de TW (fábrica oficial, `fund_escrow`, `approve_milestones`), con la cuenta como rol aprobador. No es un logo pegado.
- Se verifica on-chain: no depende de un indexer ni de la UI.

**En contra / riesgos:**
- **Pierde el núcleo "upgrade silencioso".** Las escrow de TW no se pueden actualizar, así que el pin por hash no detecta ningún cambio en el tiempo. Lo que queda es una **lista de hashes permitidos**, que es más simple. La tesis fuerte (Mainspring + flotas) debe seguir como demo principal y TW sería el segundo escenario.
- **TW ya hace la lista de hashes aprobados** en su indexer y su fábrica la impone al desplegar. Un juez de TW puede decir "esto ya lo resolvimos". La respuesta correcta: su protección vive en su infraestructura (fábrica e indexer), y la de Ancla en la **firma de quien paga**, incluso para direcciones que lleguen por fuera.
- La amenaza es plausible pero sin incidente documentado. No hay que exagerarla.
- Otra cuenta en testnet (`GD7YN2LB…`) usa la fábrica multi anterior con escrows de ensayo descritas como "pago verificable de un agente de IA". Si no es tuya, hay al menos otro equipo cerca de esta combinación [NO VERIFICADO quién es].

**Calificación:** natural como segundo bonus, y vale la pena si cuesta ≤1 día. No lo vendería como "protección contra escrows falsas de TW".

**Cómo presentarlo sin atacar a TW:**
> "Trustless Work ya identifica sus escrows por hash aprobado, tanto en la fábrica como en su indexer. Ancla lleva esa misma idea al momento de firmar: la cuenta del agente solo fondea y aprueba escrows cuyo código resuelto es uno de los hashes oficiales de TW, y lo verifica dentro de `__check_auth`, sin confiar en un indexer ni en una UI. Sirve igual para direcciones que llegan por chat o por otro agente."

Y que TW salga como quien define la lista: la guarda puede leer los hashes del `ApprovedWasmHash` de sus fábricas.

## Pendiente si se sigue por aquí (≈1 día)
1. Una copia con lógica distinta (p. ej. `release_funds` que desvía el pago) para que el demo sea más gráfico.
2. Leer la lista de hashes desde el `ApprovedWasmHash` de las fábricas, no a mano.
3. Combinar la guarda con la política de límite de gasto de OZ y con reglas `CallContract`.
4. Probar el flujo completo `release_funds` (tras fondeo y aprobación) y una multi-release.
5. Confirmar en la UI del visor que la copia aparece como "válida" (no lo probé: no tengo navegador).
6. Opcional: correr la guarda contra una escrow oficial de mainnet en modo solo simulación.
"""
open('trustless-work.md','w').write(md); print(len(md))
