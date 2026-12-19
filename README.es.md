# Ancla

Ancla es una smart account de Stellar que frena sus propias autorizaciones cuando el código del contrato que va a llamar ya no es el que estaba fijado, o cuando ese hash está revocado.

Una autorización de Soroban no incluye el hash del Wasm del contrato que llama. Un permiso de larga vida, como la regla de un agente, sigue válido si ese contrato cambia de código. [CAP-85](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0085.md) permite que una etiqueta apunte muchas instancias a un hash, así que un cambio mueve toda la flota. Ancla compara el hash que resuelve en el momento de autorizar. Fijar una implementación ya está en CAP-68. Ancla es esa defensa del lado de la cuenta, no un hallazgo nuevo. La discusión pública está en [stellar/stellar-protocol#1969](https://github.com/stellar/stellar-protocol/discussions/1969).

Es un prototipo de hackathon en **testnet**. No está auditado y no está en mainnet.

[English](README.md) · [Demo](https://ancla-mu.vercel.app) · [Límites](docs/LIMITES.md) · [Guion](docs/DEMO.md)

![Demo de Ancla en testnet de Stellar: la firma no ve el código y la cuenta compara el hash fijado](docs/images/demo-hero.jpg)

## Por qué este proyecto

El valor es un chequeo que la cuenta hace por sí misma, en el momento de autorizar.

- El hueco es concreto. La firma no lleva el hash del código, así que un permiso puede sobrevivir al código para el que se dio.
- El chequeo se aplica en la cadena, dentro de `__check_auth`, antes de que la llamada siga.
- El dueño elige el código. Un cambio posterior no hereda el permiso viejo. El dueño revisa el hash nuevo y lo fija.
- La revocación es aparte del pin. Un hash puede coincidir con el pin y aun así ser rechazado por el registro.
- La demo usa transacciones reales de testnet de Stellar. Las llamadas bloqueadas tienen códigos de error leídos de los eventos de diagnóstico: 3, 4, 102, 107 y 109.
- Ancla queda al lado de herramientas que ya existen. Mainspring protege al operador de la flota. La fábrica de Trustless Work ya rechaza un Wasm que ella no aprobó. Ancla protege a la cuenta que ya dio el permiso, y fija el receptor cuando el código de ese receptor puede cambiar.

La página pública es la demo: [https://ancla-mu.vercel.app](https://ancla-mu.vercel.app). El simulador y la evidencia corren en el navegador. La consola en vivo firma transacciones reales de testnet mediante un servidor local, porque las llaves de prueba se quedan en la máquina que corre la demo.

## Qué hace

La cuenta es una smart account de OpenZeppelin. En `__check_auth` compara el hash resuelto hoy con el hash fijado para esa llamada. Un registro de revocación puede rechazar un hash aunque el pin coincida. La política code-pin hace el mismo chequeo para una regla.

La demo usa [Mainspring](https://github.com/theahaco/mainspring) como operador de una flota chica (etiqueta `tipjar`, código A y luego B). Mainspring protege al operador con timelock, pin por instancia y un rollback de un paso. No tiene lista de revocados y no frena a una cuenta que ya dio un permiso de larga vida. Ancla es esa cuenta. En el ensayo del 10 de diciembre de 2026, el `execute` que pasó `tipjar` de A a B no emitió el símbolo de sistema `executable_update`. Sí emitió `upgrade_executed`. Transacción [`b804aa27…`](https://stellar.expert/explorer/testnet/tx/b804aa27b330b84f3e983f5eae6b72fd5e330dab1d620ef89d5b1a95ec41a57d).

El segundo acto usa un escrow oficial de [Trustless Work](https://trustlesswork.com). La cuenta puede fijar el código del receptor. La fábrica de Trustless Work ya rechaza un hash que ella no aprobó. Ancla no reemplaza ese chequeo. Fija a quién se le paga cuando el receptor es un contrato cuyo código puede cambiar.

Si el código cambió, la llamada falla con el código 3. Si el hash está revocado, falla con el 4. Una regla sin política puede saltarse ese chequeo. Ese hueco es real. El pin de cuenta lo cierra con el código 102. Un release sin pin del receptor falla con el 107. Si el código del receptor cambió, falla con el 109.

## Cómo usa Stellar

- Contratos Soroban, incluido el `__check_auth` de la cuenta.
- Una smart account de OpenZeppelin para Stellar, con reglas de contexto y políticas.
- Firmantes passkey, verificados con WebAuthn.
- El hash del Wasm resuelto al autorizar, que es el código que la llamada correría.
- Un registro de revocación on-chain, guardado por los contratos.
- Etiquetas de flota de Mainspring, el caso de CAP-85 que usa la demo.
- La fábrica y el escrow oficiales de Trustless Work en testnet.
- Transacciones de testnet, leídas de nuevo con el código de error del contrato en los eventos de diagnóstico.

## Demo en testnet

![Los tres actos del ensayo en testnet de Stellar, con resultados que pasan y resultados bloqueados](docs/images/demo-evidence.jpg)

Los botones usan la flota de `deployments/testnet.json`. Ese archivo se volvió a desplegar el 16 de diciembre de 2026, 3:22 p. m., hora de Costa Rica. Cuenta `CBXAGXVPOLL63IOT2RYTM4R6FZ4N2UZTHBHJAWASPSGGJ65AZ6JUJLXX`. La etiqueta `tipjar` está en el código A y ningún hash está revocado. La regla del agente vale hasta el ledger 6.407.452, unos siete días desde ese despliegue. Un retiro de 1 XLM ya pasó: [`9b7fb6f6…`](https://stellar.expert/explorer/testnet/tx/9b7fb6f64df86c050157eb77cf25d4e7b17d87a7da545ffc6e4fe1e71eccfc36).

La flota anterior no podía repetir la demo: ahí el hash B estaba revocado y su regla de agente estaba por vencer. Su cuenta era `CBWKRE2WG74S3ECYYRKY3WZBRJPNNYNSOLYL36RBHQC3AI3C5OKFSI62`. La tabla de abajo es ese ensayo, del 10 de diciembre de 2026.

Este es el recorrido que terminó. El acto 3 corrió antes del acto 2. Si el acto 2 ya revocó el hash B, un release posterior con el receptor fijado en B no pasa. La tabla completa está en `evidence/EVIDENCIA.md`. Una simulación que no se envió no es evidencia.

| Paso | Resultado | Transacción |
|---|---|---|
| La misma autorización después de A→B | Código 3 en la cadena | [`ee44cbd4…`](https://stellar.expert/explorer/testnet/tx/ee44cbd4cfca6f9e01cf682794164669a7bc648535d00786db3560450217d44b) |
| Retiro con B revocado | Código 4 en la cadena | [`830b9a08…`](https://stellar.expert/explorer/testnet/tx/830b9a08ca07dffca8ff9aaac4b8b8f07c06aa0f2ce606f1651a6cfdc3eb8a54) |
| Regla alterna y luego pin de cuenta | El bypass funciona y después el código 102 queda en la cadena | [`8d4e5cdb…`](https://stellar.expert/explorer/testnet/tx/8d4e5cdb0f633f0811317f4cb609af949f8ab97c4abecf96f57b46cb89079ea5) |
| Release sin pin del receptor | Código 107 en la cadena | [`df49da44…`](https://stellar.expert/explorer/testnet/tx/df49da446e764e03c3bee3075d0b2b5eec04b736346050f9b8e8ea6f05bc584c) |
| Release tras cambiar el código del receptor | Código 109 en la cadena | [`69a058f5…`](https://stellar.expert/explorer/testnet/tx/69a058f5463f9b80acbbef8a039aca691ce9b31e0bd04c1708d74568483b89b5) |
| Release tras re-fijar el receptor en B | El receptor recibió 498.500.000 stroops. El escrow quedó en 0 | [`43bbb9a2…`](https://stellar.expert/explorer/testnet/tx/43bbb9a264a91995423d2513e5a70bd979b8b84c4d4ad788f42e7364a5666378) |

El 16 de diciembre de 2026 esas siete transacciones se leyeron de nuevo en Horizon de testnet. Las cinco bloqueadas figuran como no exitosas. El cambio de etiqueta y el release final figuran como exitosos. Los códigos de contrato salen de los eventos de diagnóstico guardados cuando corrieron los scripts (`evidence/EVIDENCIA.md`). El 16 no se volvieron a decodificar.

Los botones de los actos los firma la passkey de software de prueba en el servidor local. En la página se puede crear un passkey y agregarlo con `add-signer` a la regla 0 del dueño, junto a ese firmante de software. El servidor todavía no envía `repin` ni `pin-receiver` con una firma WebAuthn del navegador. Un passkey creado en `localhost` no sirve en otro dominio.

## Cómo correrlo

Hace falta Rust stable, el target `wasm32v1-none`, Node.js 24, y en el keystore de Stellar las identidades `ancla-admin`, `ancla-guardian`, `ancla-owner` y `ancla-agent`. Los scripts las leen por nombre. No imprimen secretos.

```bash
cargo test --workspace
cd scripts && npm install && npm test
cd app && npm install && npm test && npm run dev
```

Abre la UI en `http://localhost:4177`. En `127.0.0.1` no se puede crear un passkey, porque WebAuthn no acepta una dirección IP como sitio. En otra terminal:

```bash
node scripts/agent-server.mjs
```

El servidor solo escucha en `127.0.0.1:8787`. Hay que reiniciarlo después de cada script de actos. Al arrancar lee `deployments/act-state.json`.

Para repetir los tres actos en una flota nueva, borra un `deployments/act-state.json` viejo. Si no, el acto 3 se salta la preparación y reutiliza el receptor anterior.

```bash
rm -f deployments/act-state.json
node scripts/deploy-testnet.mjs --fresh
node scripts/act3-trustless-work.mjs
node scripts/act1-mainspring.mjs
node scripts/act2-revocation.mjs
```

`cd scripts && npm test` se corrió el 16 de diciembre de 2026: 11 pruebas, todas pasan. `cd app && npm test` el mismo día: 11 pruebas, y `npm run build` terminó. `cargo test --workspace` es lo que corre el CI (`.github/workflows/ci.yml`). El 16 no se volvió a correr.

## Página publicada

La UI está en [https://ancla-mu.vercel.app](https://ancla-mu.vercel.app). La página llama a `http://127.0.0.1:8787` en la máquina del navegador. Ahí se arranca el servidor:

```bash
node scripts/agent-server.mjs
```

Ese servidor ya acepta `https://ancla-mu.vercel.app`, incluido el preflight de red privada de Chrome. `ANCLA_UI_ORIGIN` hace falta solo para otro origen. Rechaza cualquier otro sitio y solo escucha en loopback.

Ningún secreto va en una variable `VITE_`. La página recibe las direcciones desde el servidor local.

## Límites

Ancla compara el hash del Wasm del destino directo de cada autorización. Esa es toda la garantía.

- Las llamadas `require_auth` anidadas no están cubiertas.
- El hash no cubre los contratos que llama ese destino, ni el estado guardado de ese destino.
- Esta demo usa un consejo 1 de 1. Un miembro puede volver a suspender el mismo hash cuando vence la suspensión anterior. El tope es la duración de cada suspensión: 17.280 ledgers en esta demo.
- El passkey del navegador todavía no firma `repin` ni `pin-receiver`.
- No es una auditoría y no está en mainnet.

La lista completa está en [docs/LIMITES.md](docs/LIMITES.md).

## Siguientes pasos

- Cubrir la autorización anidada, si la cuenta puede ver esas llamadas.
- Dejar que el passkey del navegador firme `repin` y `pin-receiver`.
- Medir el crecimiento del mapa de pins y el archivado en una red real.
- Correr el registro con más de un miembro del consejo, y seguir diciendo solo lo que esa configuración prueba.
- Pedir una auditoría independiente antes de cualquier uso en mainnet.

## Herramientas

- OpenZeppelin `stellar-accounts`, revisión de git `1f88887cacd8b4788226db406dbee32527293858`, y `soroban-sdk` 28.0.0.
- Verifier WebAuthn. Los firmantes de los scripts son llaves de prueba. Las firmas van en low-S. Una firma high-S falla en la prueba local con `Error(Crypto, InvalidInput)`.
- Mainspring para la etiqueta de la flota.
- Fábrica oficial de testnet de Trustless Work `CD4UZWN7MRMW7B6C74F6ES4YMKTZGGN6UBRSDCA5QKNQSRZYS6EPTZEQ`. El hash aprobado se leyó del storage de la fábrica: `20acea4875ad1fa39b538e922f2561b5df7685cafe871958e87693e6d259b9c3`.

Aquí no se afirma cuáles de esas herramientas cuentan como bonus. La lista oficial no se volvió a leer para este archivo.

## Licencia

MIT. Ver [LICENSE](LICENSE). Los contratos de ejemplo de Mainspring en `reference/poc/contracts/mainspring/` siguen con la licencia de su propio `Cargo.toml` (Apache-2.0).
