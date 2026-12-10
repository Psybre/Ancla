# Receptor fijado (code-pinned receiver) en Trustless Work — prueba testnet

Fecha: 10-dic-2026 (America/Costa_Rica). Solo testnet. Nada público.

## Idea
Ancla no protege el escrow (inmutable, ya con allowlist de hash en la factory de TW) sino **a quién paga**: el `receiver`. Si el receiver es un contrato (instancia Mainspring en un tag CAP-85) y su código cambia mientras el escrow está abierto, la cuenta Ancla (aprobadora y release_signer del escrow) **se niega a firmar `release_funds`** hasta que el dueño re-fije el hash.

## Qué se construyó
- Cuenta OZ smart account `ancla_receiver_pin_account` (copia de `code-guard-account` + pines de receptor), `CBEDSTF2YXVWM5V2MKEBXKPB36JNK7OKGDLVEYOBTW4ARN524X7LEXTR`.
- `pin_receiver(escrow, hash_esperado)`: llamada normal (fuera de auth) que lee `get_escrow().roles.receiver`, exige `receiver.executable() == Wasm(hash)` y guarda el pin por dirección de escrow.
- `__check_auth`: para `release_funds` / `approve_and_release_milestones` exige pin (#107), que el hash resuelto hoy del receptor coincida con el pin (#109) y que no esté revocado en el registro (#110).
- Receptor: instancia Mainspring `CDIXJFSIH3GQMPRB2EZ2VJFSLRC5E7EU4YHKIRHZCCUVH7LZK3SOM5BY` sobre el tag `receptor` (Spring `CABOIFJG…2CCP`).
- Escrows creados con la **factory oficial TW testnet** (`CD4UZWN7…PTZEQ`, wasm oficial `20acea48…9c3`), no con un wasm propio.

## Resultados por paso (escrow E6: flujo A→B pedido; E5: reversión B→A; E = primera corrida)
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

Variante E5 (revertir el receptor en vez de re-fijar): pin B [`897a7df282…`](https://stellar.expert/explorer/testnet/tx/897a7df282c8ff3c898dbea0ad639a26bc537d530c23010766138a92480629d3) → rollback del tag a A (guardián) [`4713ff1e61…`](https://stellar.expert/explorer/testnet/tx/4713ff1e61e604c754ca6e411f82740d24e898dadcd081cd5f40a043f8993b10) → release bloqueado #109 [`9628b11bd4…`](https://stellar.expert/explorer/testnet/tx/9628b11bd45395adb932221dfae3acb4e142ef4a51f534bfc2f26714f9d6e449) → repin A [`bc7e369b84…`](https://stellar.expert/explorer/testnet/tx/bc7e369b84f4cd434578ba50706f3202a0043854da2a8f1571a112f536e3e1d9) → release OK [`8618e51f6d…`](https://stellar.expert/explorer/testnet/tx/8618e51f6ddb6812bd0eba4507c32007b6b6a5650565ca6060efd00f03cee1a0). Sin pin en E5: [`c688ff2625…`](https://stellar.expert/explorer/testnet/tx/c688ff2625e412d543762c2a1304965cd274bb95d945a46a0e4af5d1a8c12337) (#107).
Primera corrida (escrow E): flujo feliz completo con release OK [`11fbc98c48…`](https://stellar.expert/explorer/testnet/tx/11fbc98c48ff210942092c19317374f72ec495359b7d63fb43431ec2013982b5).

Mismo resultado de saldos en E5 (receptor 1,495,500,000 → 1,994,000,000, escrow en 0).

## Preguntas de verificación
- ¿Una dirección C puede ser release_signer / approver en la factory v2 actual? **Sí** (aceptado y funcionó on-chain en E, E5, E6).
- ¿El receiver puede ser una dirección C y el release le transfiere? **Sí**: el escrow le pagó el neto (tras 0.3% de fee TW). La ruta CCTP solo se activa si el receiver registra destino cross-chain.
- ¿Cómo lee el guard el receiver (está en el estado del escrow, no en los args)? Dentro de `__check_auth` **no se puede** llamar a `get_escrow` (el escrow está en la pila de llamadas → re-entrada prohibida). Solución limpia: pin previo por id de escrow con `pin_receiver`, que lee `get_escrow().roles.receiver` fuera de auth. Una vez fondeado, TW bloquea los roles (update_escrow → `EscrowPropertiesMismatch`), así que el pin no puede quedar obsoleto por cambio de receiver, solo por cambio de código.

## Honestidad sobre las pruebas de bloqueo
Mis primeros intentos de "tx forzada" (para mostrar el fallo on-chain cuando la simulación ya falla con `Auth InvalidAction`) fallaron por huella (footprint) incompleta o por tx inválida (`tx_soroban_invalid`), no por el pin. Esas txs (E3/E4 y las primeras de E) **no las cuento como evidencia**. Las de arriba (pasos 3 y 6, E5) se verificaron leyendo los eventos de diagnóstico de cada tx: `contractCode 107` / `109` respectivamente. Para los pasos de bloqueo la simulación normal ya falla con `Error(Auth, InvalidAction)` (el código real solo se ve con la tx forzada).

## Paso 5: evidencia de receptores/roles C en TW
- Nota de investigación del repo de TW (`agentic-escrow-research`, 2-nov-2026): contratos C como approver / release_signer / platform / dispute resolver en escrows single-release testnet, **receiver y service provider eran cuentas clásicas**; multi-release no probado; prototipo sin auditar, un solo implementador. Es evidencia de roles C, **no de receiver C**.
- Muestra de 10 escrows testnet antiguos que tenía a mano (wasm vieja, el payee es `service_provider`): todos roles G. Muestra chica, no representativa.
- Mainnet: no revisé [NO VERIFICADO]. Docs de TW sobre "vault" como receptor: no encontré; los hits de "vault" en docs son secretos del indexer, no receptores [NO VERIFICADO fuera de lo clonado].

## Costos (testnet)
Cada `pin_receiver` ~4.2M instrucciones; `release_funds` autorizado ~4.9M instrucciones, 16 lecturas / 5 escrituras; tarifas de unas decenas de miles de stroops, muy por debajo de límites.

## Limitaciones
- El pin se hace **después de fondear** (roles bloqueados antes de leerse bien) → hay una ventana pre-pin en la que `release` ya está bloqueado (#107), no abierta.
- Cubre solo el código del receptor, no sus dependencias/storage [NO VERIFICADO].
- Mainspring no tiene protección contra downgrade: un rollback también cambia el hash y se bloquea (esa es justo la gracia).
- Receptor C es raro en TW hoy (ver paso 5); el guard solo agrega valor si el receptor es un contrato actualizable.
- Pin vive en la cuenta Ancla: quien controle la cuenta puede re-fijar (es la decisión humana, no automática).

## Veredicto honesto
Funciona limpio on-chain con el wasm oficial de TW, sin tocar TW: bloquea el release cuando cambia el código del receptor y lo habilita al re-fijar. Mejor encaje con la tesis Ancla que el allowlist de hash de escrow (TW ya lo cubre), y usa Mainspring + OZ smart account + TW (2 bonos más el propio). Pero es algo incómodo: requiere receptor-contrato (poco común en TW), requiere el paso extra `pin_receiver` y el caso se explica mejor como "pagos a vaults/agentes actualizables". Sorprende a un juez como demo de composición; no lo vendería como caso masivo de TW. Un juez de TW lo apreciará más enmarcado como "capa opcional del lado pagador, TW intacto".
