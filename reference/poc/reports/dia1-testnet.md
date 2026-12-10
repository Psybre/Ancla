# Ancla v2: prueba de descarte del día 1 en testnet

Fecha: 10 dic 2026 (hora de Costa Rica). Red: Stellar testnet, protocolo 28 (CAP-85).
Herramientas: stellar-cli 30.0.1, @stellar/stellar-sdk 17.5.0, soroban-sdk 28.0.0, OZ stellar-contracts 0.8.0 (commit 1f88887) y Mainspring (commit e16cbf9).
Llaves: nuevas, solo de testnet, en `keys/` (chmod 700). Se fondearon únicamente con friendbot y los secretos nunca se imprimieron.
Código: `src/oz/examples/ancla/{revocation-registry,code-pin-policy,pinned-account}`, el arnés de pruebas en `js/` y la bitácora en `txlog.jsonl` y `state.json`.

## Veredicto
**El criterio de descarte NO se activó y Ancla v2 sigue adelante.**
- La política sí puede leer el código de destino resuelto (`Address::executable()`) dentro de `enforce` / `__check_auth`. Una firma pendiente hecha antes del cambio de etiqueta queda rechazada on-chain.
- El bypass por otra regla es real si la protección vive solo en la política, pero se cierra a nivel de cuenta: hay un chequeo de pin en `__check_auth` que se ejecuta antes de evaluar cualquier regla, y se probó on-chain.

## Resultados por chequeo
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

Nota: las fallas on-chain se forzaron enviando la tx con el SorobanTransactionData de antes del cambio (resourceFee 50M), porque la simulación de una tx que falla no devuelve footprint. Los códigos (#3, #4, #102) se extrajeron de los eventos de diagnóstico con `js/diag.mjs`.

## Archivado (chequeo 3h)
- **Prueba local** (`src/mainspring/contracts/spring/src/ancla_archive.rs`): se avanzaron 3,6 M ledgers renovando solo las instancias, sin tocar la entrada de referencia ni el código. Después de eso, `executable()` seguía resolviendo A y la instancia corría.
  - En testutils, el host restaura automáticamente las entradas archivadas; no las trata como ausentes.
- **Comportamiento esperado en la red:** desde el protocolo 23 (CAP-62/66), una entrada persistente archivada que está en el footprint se **restaura automáticamente** (pagando renta) con su último valor; en p22 la tx fallaba antes de entrar al host. Fuente: respuesta de dmkozh en la discusión de CAP-68 (github.com/orgs/stellar/discussions/1626).
  - En ningún caso se lee "ausente" en lugar del valor real. Una entrada fuera del footprint hace fallar la tx.
- **Consecuencia para Ancla:**
  - Todo el estado de Ancla es persistent o instance: el pin de la política, el mapa de pins de la cuenta y `Revoked(hash)` del registro. No se usa temporary.
  - Si falta el pin, la política falla con NotInstalled (#1).
  - **No hay camino de fail-open por archivado.**
  - Regla de diseño: **nunca** guardar revocaciones en storage temporary, porque esas sí se borran al expirar.
- Falta: archivar una entrada real en testnet. No es práctico porque el TTL de Mainspring es de unos 3,1 M ledgers.

## Costos y recursos (fees cobrados en stroops)
- Agregar una regla con política: 2.529.019 (instr. 4,63 M).
- Primer retiro del agente con política: 854.132 (instr. 4,12 M; 17 entradas de lectura y 3 de escritura). El retiro después del repin cuesta 11.982 (instr. 4,14 M).
- Execute de Mainspring (cambio de etiqueta): 1.769.243 (instr. 887 K).
- Retiro por la regla sin política: 236.823 (instr. 3,07 M). La política code_pin agrega unos 1,1 M de instrucciones.
- Control `pin()`: 9.116 (instr. 2,9 M).
- Las tx fallidas forzadas costaron unos 10 K.
- Wasm de la cuenta: 47.564 bytes.

## Hallazgos clave para el diseño
1. **El cambio de etiqueta no emite `executable_update`.** Un monitor que solo escuche ese evento de sistema no ve upgrades de flota. Ancla tiene que verificar en el punto de uso (eso es justamente lo que hace) y no depender de indexadores. Este es un argumento fuerte para el pitch.
2. **El payload de auth de Soroban no incluye el hash Wasm.** Por eso una firma pendiente sobrevive a un upgrade; solo la política o la cuenta la frenan (demostrado en 3c).
3. **El bypass existe** si la cuenta permite reglas sin política para el mismo firmante. Se cierra con el pin a nivel de cuenta (`__check_auth`) y con higiene de firmantes (un firmante de agente no debe estar en reglas Default).
4. **Mainspring no tiene protección contra downgrade.** Un rollback a un hash viejo pasaría el pin si ese hash es el pineado. El registro de revocaciones cubre ese caso.

## Estado de testnet que quedó
- La etiqueta "tipjar" apunta a B, y B está revocado en el registro.
- jar2 quedó pineado (`pin()`) a B, así que ya no sigue la etiqueta.
- La cuenta tiene las reglas 0 (dueño), 1 (agente + code_pin=B) y 2 ("agent-any", sin política), más el pin de cuenta jar1→B.
- Un primer intento falló porque las entradas addressV2 no se firmaron, y el script cambió la etiqueta antes de tiempo (propose e9a3272c…, execute bbf5cd9c…). Se revirtió con un rollback del guardian ([dfc5506b…](https://stellar.expert/explorer/testnet/tx/dfc5506bd82d6a08156c67a0466dfb9db95f3acaf1415340b233145ba22851bc)).

## Pendiente para los días 2 a 5
- **Día 2:** firmante passkey/WebAuthn (bonus Passkey Kit / OZ) en lugar de ed25519. Agregar `valid_until` en la regla del agente y deploy limpio en testnet desde cero.
- **Día 3:** gobernanza asimétrica de revocación: el publicador se auto-revoca, cualquier miembro (1 de N) puede suspender y se requiere M de N para una revocación permanente. Agregar un evento `revoked` indexable.
- **Día 4:** UI y demo: mostrar "firma pendiente → upgrade → bloqueada → repin consciente", y el bypass cerrado.
- **Día 5:** README con límites (dependencias de contratos llamados internamente que el pin no cubre, crecimiento del mapa de pins en instance, costo de unos 1,1 M de instrucciones), video y envío antes del corte del 14 de diciembre para tener margen.
- Pendiente también: considerar Reflector o Trustless Work como segundo bonus.
- [NO VERIFICADO] Si la cobertura del pin llega a sub-llamadas (`require_auth` anidado de contratos que jar1 llama). Hoy solo se valida el destino directo de cada contexto.
