# Ancla V2: verificación de las dos respuestas de IA

Fecha: 10 de diciembre de 2026 (hora de Costa Rica).

Leí directamente estas fuentes:
- el texto de CAP-85 y CAP-68;
- la discusión #1969;
- el código de Mainspring, que además compilé y probé en local;
- el código y el CHANGELOG/SECURITY de passkey-kit;
- el código de OZ stellar-contracts (commit del 4-dic-2026);
- el código de Trustless Work que ya tenía en caché;
- la página de protocolos de stellar.org;
- la reunión de desarrolladores del 9 de julio;
- los README de los otros 3 repos.

Las búsquedas fueron genéricas, no publiqué nada y no usé llaves.

Pruebas locales: `/workspace/hackathon-db/ancla-probe/`. Corrí el host de soroban-sdk 28 (testutils). **No es testnet.**

Leyenda: ✅ verificado · ⚠️ parcial o con matiz · ❌ falso o desactualizado.

---

## 1. Mainspring: ¿existe y mata al núcleo original de Ancla?

**✅ Existe** (https://github.com/mainspring-labs/mainspring-contracts).

**Qué es:**
- Un contrato dueño ("Spring") para referencias CAP-85:
  - `create_tag`, `propose`, y `execute` (lo puede llamar cualquiera, después del timelock);
  - un timelock por tag que solo puede subir;
  - `cancel` y `rollback` de **un solo paso**, que pueden hacer el admin o un guardián;
  - historial de versiones y eventos.
- Una factory.
- Un crate para instancias con `attach`, **`pin()`** (lee `current_contract_address().executable()` y vuelve a hash directo) y `extend_ttl`.
- El Spring **no tiene función de upgrade propia**.

**Fechas y madurez:**
- El repo se creó el 5-oct-2026. Tiene 21 commits, todos del 5-oct, de un solo autor (Dillon Ofili, @0dillon).
- El README dice "v0.1, unaudited". Tiene 0 estrellas.
- Tiene 17 issues abiertos el mismo día con etiquetas `complexity: low/medium/high`. Parece un repo preparado para un programa de contribuciones [inferencia, NO VERIFICADO].
- No vi señales de que sea una entrega de hackathon.

**Lo que probé en local** (sus 21 tests pasan con sdk 28.0.0, más 7 pruebas mías en `ancla_probe.rs`):
- `executable()` de una instancia CAP-85 devuelve `Wasm(hash_resuelto)`. ✅ (su test línea 192 y mi p6)
- **Mainspring no bloquea downgrades:** después de ejecutar v2, `propose(v1)` es aceptado (p4). Solo rechaza el mismo hash. No tiene lista de revocados ni checks de invariantes.

**¿Mata al núcleo original?** **En gran parte, sí.**
- De lo que vendía Ancla, Mainspring ya cubre el timelock con ventana de salida, el pin por instancia, el rollback de flota y el dueño no-upgradeable.
- Lo que queda propio es solo:
  - lista de revocados y orden de versiones (anti-downgrade);
  - sonda o invariantes.
- Eso es incremental: sería un PR a Mainspring, no un proyecto nuevo.
- **El núcleo original de Ancla baja a ~5,5.**

## 2. Pivote de la IA #1: autorización ligada al hash

| Afirmación | Veredicto | Evidencia |
|---|---|---|
| `Address::executable()` / `get_address_executable` devuelve el hash resuelto para una referencia CAP-85 | ✅ | CAP-85 §"get_address_executable host function update" y "Design Rationale". Test de Mainspring. Mi p6 |
| Un guard compara el hash y rechaza tras el cambio A→B | ✅ (local) | p6: antes del cambio, ok; después, rechazo. Costo local del guard ≈ 0,41 M de instrucciones de CPU (contratos nativos más un Wasm; es un orden de magnitud, no una medición de red) |
| Una autorización firmada sigue valiendo después de un upgrade | ✅ por XDR | El payload firmado `HashIdPreimageSorobanAuthorization` = {network_id, nonce, signature_expiration_ledger, invocation(contract, fn, args, subinvocaciones)}. **No incluye el hash del Wasm** (stellar-xdr 28). Vale hasta la expiración y se consume con el nonce |
| ¿El escenario "firmo ahora, ejecuto después" es real? | ⚠️ angosto | passkey-kit firma por defecto con una ventana de **30 s** (`DEFAULT_TIMEOUT_SECONDS = 30`, ≈6 ledgers). Para despliegues usa 720 ledgers. Un upgrade dentro de esa ventana exige un dueño malicioso que lo coordine. El caso **amplio** son los **permisos de larga vida**: context rules de OZ con `valid_until`, session keys o agentes. Ahí "este signer puede llamar al contrato X" sigue vigente aunque el código de X cambie |
| ¿Volver a firmar haría trivial la demo? | ⚠️ | Si la demo usa una firma de 30 s, sí. Con un permiso de larga vida (regla de agente o sesión) **no**: la misma regla queda bloqueada después del cambio sin firmar nada nuevo |
| "Esto ya existe: CAP-68" | ✅ | CAP-68 (P23) da como motivación literal que las cuentas puedan "pin the exact implementations of their dependencies… restricted authorization privileges to separate 'session' contracts without worrying about the change in the implementation". **El concepto es del protocolo y no es novedoso** |
| Soneso ya documenta checks de hash antes de firmar | ⚠️ | El SDK iOS de Soneso resuelve referencias CAP-85 del lado del cliente (`getExternalRefWasmHash`) y advierte que "repointing the tag later changes the code the instance runs". No encontré un "check antes de firmar" como tal |
| Smart Account Kit consulta el Wasm para decidir cómo firmar | ⚠️ NO VERIFICADO | Lo que sí encontré es que **passkey-kit** verifica el código de la wallet al conectar (`verifyWasmHash`) |
| ¿OZ ya trae una política que fije el hash del destino de una llamada? | ✅ no existe (al 4-dic) | En `packages/accounts`, el ejecutable solo aparece para contextos `CreateContract`. Las reglas `CallContract(address)` son por dirección. Políticas existentes: threshold, weighted, spending_limit, recipient_guard, social_recovery. **No hay ninguna que fije el código del destino.** No busqué en todo el ecosistema [NO VERIFICADO exhaustivo] |

**Límite honesto:** dmkozh dejó escrito en #1969 (21-jul) que "pinning implementation has very narrow guarantees and basically requires the pinned contract to have no (valuable) state". El hash no cubre:
- estado ni configuración;
- dependencias (token, oráculo);
- el dueño cambiando parámetros.

## 3. Afirmaciones de la IA #2

| Afirmación | Veredicto | Evidencia |
|---|---|---|
| Semántica de referencias: `del_contract_data` falla, solo puede apuntar a un ContractCode que exista, y la controla el dueño | ✅ | CAP-85 §"ExecutableTagObject host object type" y "Security Concerns" |
| #1969 la abrió mootz12 el 25-jun y dmkozh comentó el 29-jun | ✅ | dmkozh **también** comentó el 25-jun. La cita "old vulnerable (but compatible) Wasm, which is hard to detect… can't really do anything about that failure mode at the protocol level" es del 29-jun-2026 (22:25 UTC = 16:25 hora de CR) |
| "Los 4 hashes de passkey-kit con `update_signer` sin auth no existen" | ❌ **la IA #2 se equivoca; tu dato era correcto** | `stellar/passkey-kit` `SECURITY.md` y `src/constants.ts` `KNOWN_VULNERABLE_WALLET_WASM_HASHES` listan **4 hashes de mainnet** cuyo `update_signer` no tiene autorización. Se corrigió en el código fuente con el commit `dcc6e3dc9c` (27-mar-2025), y "deployed wallets keep the old code until their owner upgrades them". Desde v0.20.1 (27-nov-2026) el kit se niega a hacer upgrade hacia esos hashes. Matiz: **no es un caso CAP-85**, porque esas wallets se actualizan una por una |
| passkey-kit v0.17.0, release de seguridad del 1-sep | ✅ | Release del 1-sep-2026, "closes accepted-code wallet redirection during passkey wallet discovery" |
| `verifyWasmHash` viene apagado por defecto | ❌ desactualizado | CHANGELOG 0.16.0 (4-ago-2026): "verifyWasmHash is now on by default for untrusted resolution" |
| Compara contra un manifiesto "known-good" en un archivo | ⚠️ | Hay manifiestos de despliegue fechados (`docs/deployments-2026-09-01.md`) y listas de hashes como constantes en el SDK. Es una lista **off-chain** dentro del SDK: eso sí respalda la idea de un registro on-chain |
| OZ stellar-governance trae un módulo Timelock | ✅ | docs.rs stellar-governance 0.8.0: módulos `governor`, `timelock`, `votes` |
| Zenex sacó el upgrade de su governance | ⚠️ NO VERIFICADO | La página que cita la IA no devolvió nada. La documentación oficial (docs.zenex.trade) dice que el mercado, el oráculo y la factory **se pueden actualizar** por el dueño, y que ese dueño es **una sola cuenta, sin timelock** (lectura del 2-oct-2026). No encontré el retiro del upgrade en governance |
| OZ stellar-upgrader-cli | ✅ | Existe. Es un plugin de CLI off-chain que revisa antes de hacer el upgrade. No compite |
| "Mutabilidad oculta no documentada por SDF" | ❌ | **Está documentada y se discutió.** CAP-85 explica en "Design Rationale" por qué devuelve el hash resuelto. En #1969, brozorec (OZ) objetó el 17 y 22-jul que "makes the management relationship invisible" y propuso un SEP. dmkozh respondió que hoy basta con un SEP. leighmcculloch notó la asimetría el 20-ago. **No es un hallazgo nuevo; es un debate abierto con postura de los mantenedores** |
| Protocol 28 en mainnet el 16-sep-2026 | ✅ | stellar.org/protocol-upgrades: "Protocol 28 9/16/26 – CAP-0083, CAP-0085, CAP-0086" |
| "No sabés si después de reescribir la referencia una llamada en la misma tx ya corre el Wasm nuevo" (las dos IA) | ✅ resuelto en local | p1: llamada → cambio de tag → llamada **en la misma invocación** = v1 y luego v2. p2: sin llamada previa = v2. p3: si se hace panic después del cambio, el tag revierte. "Se aplica al terminar la función actual" vale solo para `update_current_contract_*` (auto-update), **no** para escribir el tag. Falta confirmarlo en testnet |
| ¿Cambiar el tag emite el evento de sistema `executable_update`? | ⚠️ sin resolver | El CAP solo lo menciona para `update_current_contract_executable_ref`. Mi prueba local no lo resuelve, porque testutils no devolvió eventos de sistema ni para el control (`pin`). UpgradeTrace dice que todavía no resuelve los tags. **Hay que probarlo en testnet.** Si no se emite, un upgrade de flota no deja rastro por instancia |

## 4. Propuestas de la IA #2

| Propuesta | Veredicto |
|---|---|
| Ancla como `executable_owner` nativo y no upgradeable | ✅ como diseño, ❌ como novedad: **Mainspring ya lo hace** |
| Revocación por prueba de exploit sobre un canario | ⚠️ Cabe en el presupuesto: en local, 3 llamadas cruzadas más el cambio ≈ 0,94 M instrucciones; el límite por tx de la red es mucho mayor [valor exacto NO VERIFICADO]. **La solidez es débil:** (1) la prueba es un **PoC público on-chain**, que expone a las instancias "pineadas" y a copias no CAP-85 con ese mismo Wasm; (2) solo cubre invariantes que el publicador eligió; (3) el canario no tiene el estado ni los fondos de producción, así que muchos exploits no se reproducen; (4) un invariante mal definido permite revocar binarios buenos (DoS de la flota); (5) el rollback automático puede ser incompatible con el estado (migración perezosa, CAP-86). Solo como stretch |
| Bounty de Trustless Work en la misma tx | ⚠️ El código de TW deja los **roles fijos una vez fondeado** (`existing.roles != new_escrow.roles` → error), así que el receptor no puede ser un cazador desconocido. Dos rutas cerradas: `resolve_dispute` (puede pagarle a cualquiera) exige disputa previa y **el resolver no puede abrirla** (`DisputeResolverCannotDisputeTheEscrow`); y aprobar requiere un `status` no vacío que pone el service_provider. **Ruta que funciona:** Ancla = service_provider + approver + release_signer + receiver; libera hacia sí misma (menos 0,3 %) y reenvía al cazador. Que una dirección C pase `require_auth` cuando es el invocador directo es estándar en Soroban, pero no lo probé con TW. **Conclusión: TW queda como bóveda decorativa** |
| Revocación asimétrica (suspensión 1 de N que expira, revocación permanente M de N con timelock) | ✅ Diseño sensato y barato. La suspensión solo puede frenar *adopciones o ejecuciones nuevas*; no detiene código que ya corre sin un rollback |
| Lista de revocados append-only, usable fuera de CAP-85 | ✅ **Es la pieza más útil.** passkey-kit demuestra la necesidad: mantiene 4 hashes vulnerables de mainnet como constante off-chain. Límite: solo protege a quien la consulta (una política de cuenta o un SDK) |

---

## (a) Núcleo más fuerte

**Ranking:**

1. **Combinación "Permisos con código fijado" (recomendado):**
   - **Núcleo:** una **política de smart account OZ (`code_pin`)**. En cada llamada de una regla `CallContract(X)` lee `X.executable()` y exige que coincida con el hash fijado al crear la regla, y que **no** esté en el registro de revocados.
   - **Registro de revocados on-chain:**
     - auto-revocación del publicador;
     - suspensión 1 de N con vencimiento;
     - revocación permanente M de N.
   - **Opcional:** `execute_checked` para firmas puntuales con plazo largo.
   - **Demo con Mainspring como dueño real** de la flota (interop, no competencia):
     1. un agente o sesión con permiso para X;
     2. el tag cambia de A a B;
     3. la **misma regla** queda bloqueada sin firmar nada nuevo;
     4. el usuario re-fija a B con passkey;
     5. B se revoca y queda bloqueado.
   - **Por qué este:**
     - protege el lado que nadie cubre (el consumidor);
     - es on-chain;
     - usa smart accounts de forma central (bono);
     - responde con evidencia real (los 4 hashes de passkey-kit);
     - complementa a Mainspring en vez de copiarlo.
2. **Dueño + revocación por prueba de exploit:** más vistoso, pero con fallas de solidez (§4) y en gran parte cubierto por Mainspring. Solo como stretch.
3. **Guard `execute_checked` solo:** demasiado angosto (firmas de 30 s), y el concepto es de CAP-68.

## (b) Qué es nuevo de verdad

| Proyecto | Lado | Qué hace | Qué no hace |
|---|---|---|---|
| Mainspring (5-oct-2026) | Operador | Dueño CAP-85: timelock, pin, rollback de un paso | Revocados, anti-downgrade, protección del lado del usuario |
| ogenyialice120/soroban-upgrade-manager (creado 31-ago, último push 25-nov-2026) | Operador | Votos + timelock para `update_current_contract_wasm` | Nada de CAP-85 ni del lado del usuario |
| DNO8/ReleaseProof (6-dic-2026, "judge walkthrough") | Operador | 2 passkeys aprueban el hash exacto del upgrade | Nada después del upgrade ni del lado del usuario. Probable competidor en alguna hackathon [NO VERIFICADO cuál] |
| Dev-dave01/UpgradeTrace (8-dic-2026) | Off-chain | Indexa swaps de Wasm | No resuelve tags CAP-85 (lo dice el propio README). Sin enforcement |
| passkey-kit | SDK off-chain | Lista de hashes vulnerables y verificación de código de *su* wallet | No hay enforcement on-chain ni un registro reutilizable |

**Lo genuinamente nuevo:**
- **Que se cumpla on-chain, dentro de la cuenta,** que un permiso de larga vida deje de valer si cambia el código del destino o si ese código está revocado.
- Que haya un **registro de revocados on-chain** que consuman las cuentas.

El **concepto** (fijar implementaciones) es de CAP-68. Lo nuevo es la implementación como política OZ, el registro y la composición con CAP-85.

## (c) Nota honesta (rúbrica no oficial)

| Criterio | Ancla V2 combinada | Comentario |
|---|---|---|
| Innovación | 6,5 | Concepto previsto en CAP-68; implementación y registro nuevos; Mainspring ya ocupa el lado operador |
| Impacto LatAm | 3,5 | Indirecto: wallets y agentes en general |
| Uso de Stellar | 8 | CAP-85 + CAP-68 + política OZ en `__check_auth` + passkeys |
| Prototipo y demo | 7 | Factible: lo crítico ya pasa en local; falta testnet |
| **Global** | **≈6,6** | Las notas de las IA (7,8 y 7,6) están **infladas**: dan por nueva una "mutabilidad oculta" que ya se debatió y no descuentan a Mainspring |

- **Frente a Pergamino V3 (6,5): empate técnico.** Ancla V2 gana con un juez de SDF/OZ y pierde en LatAm y en el voto de la comunidad.
- El núcleo original de Ancla queda en **~5,5** después de Mainspring.
- No di probabilidades de ganar.

## (d) Pruebas del día 1 (10-dic) y criterios de abandono

**En testnet, hoy:**
1. Instalar stellar-cli ≥ 25.2. Desplegar el Spring de Mainspring y 2 instancias tipjar por referencia.
   - Verificar `executable()` desde un contrato independiente: el hash resuelto antes y después del cambio.
   - Repetir p1–p3 en red real.
2. Ver si al escribir el tag se emite `executable_update` (en `getEvents` o en el meta de la tx). Define si el argumento de "upgrade silencioso" sirve.
3. **Crítica:** cuenta OZ (stellar-contracts main) con una regla `CallContract(jar)` y una política mínima `code_pin`.
   - Simular una llamada antes del cambio (pasa) y la **misma** después (falla).
   - Confirmar que la simulación agrega al footprint la instancia, la entrada del tag y el código del destino.
   - Si la referencia está archivada, debe fallar cerrado.
4. Medir el costo real de la política (CPU y lecturas) frente a los límites de la red.

**Criterios de abandono:**
- **11-dic, fin del día:** si la política OZ no puede leer `executable()` del destino en `enforce` (por footprint, por la forma del contexto o por restricciones de la política) **y** el guard wrapper tampoco cierra la ruta alternativa (el mismo signer gastando por otra regla) → **abandonar y volver a Pergamino.**
- **14-dic (corte):** si no corre en testnet la demo de punta a punta (permiso vigente → cambio A→B → misma regla bloqueada → re-fijar → hash revocado bloqueado) → **abandonar.**
- La sonda canario y el bounty de TW quedan fuera salvo que todo lo anterior esté verde el 16-dic.
