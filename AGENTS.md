# AGENTS.md — Plan operativo para las IAs del proyecto Ancla v2

> **Léeme primero.** Este archivo le dice a *cada* IA qué hacer, en qué orden, con qué archivos, con qué comandos y cómo saber que terminó. El contexto completo del proyecto (hackathon, problema, arquitectura, evidencia, riesgos, pitch) está en `docs/internal/PLAN.md` (en la carpeta de Grok Bot: `/workspace/hackathon-db/ancla-plan/PLAN.md`). **Antes de hacer cualquier tarea lee `docs/PLAN.md` completo.** No asumas nada que no esté escrito ahí o en `evidence/`.
>
> **Repo del proyecto:** https://github.com/Psybre/Ancla.git — **público** por decisión de Esteban (10-dic-2026, 3:18 p. m. hora de CR). Push a ese repo está permitido. No vincular a Esteban, ZEEK ni Dev3pack (D-1).
> ⚠️ El repo ya era público y contiene `AGENTS.md` y `PLAN.md` (estrategia y nombres de organizaciones). Esteban decidió dejarlo así. No crear otros repos, gists, issues ni posts.
>
> Versión: 10-dic-2026, 2:58 p. m. (hora de Costa Rica, UTC-6) — incluye el ajuste de roles de infraestructura decidido por Esteban (Cursor dueño del montaje/infra; ver §2 y §10). Idioma de trabajo: español (Costa Rica, neutro-técnico); código y comentarios técnicos en inglés; el README público en inglés (ver D-3 en PLAN §14).
> Todo lo marcado 🟡 es **propuesta**, no un hecho ni una decisión del dueño. Lo marcado ✅ está probado y tiene evidencia. [NO VERIFICADO] = no confirmado: no lo des por cierto.

---

## 0. Misión en tres líneas
1. Construir **Ancla v2**: una smart account OpenZeppelin para Stellar/Soroban que, en `__check_auth`, compara el hash de Wasm **resuelto hoy** de cada contrato destino con el hash **fijado** por el usuario y contra un **registro de revocación on-chain**, y falla si no coincide.
2. Demostrarlo en **testnet** con tres actos: (1) upgrade silencioso con Mainspring como dueño de la flota; (2) revocación y bypass por otra regla cerrado a nivel de cuenta; (3) escrow **oficial** de Trustless Work con **receptor fijado**.
3. Entregar a la hackathon **Build Your Bridge** (Stellar/Soroban) **antes del 20-dic-2026, 8:59 p. m. hora de Costa Rica** (meta interna: 19-dic): repo público (solo en el último paso), README, pitch deck y video.

Corte interno de funcionalidad: **lunes 14-dic-2026**. Si en ese corte la demo de punta a punta no corre en testnet, se aplica el criterio de abandono de PLAN §12 (volver a Pergamino V3) **y se avisa a Esteban de inmediato**.

---

## 1. Reglas duras (aplican a TODAS las IAs, sin excepción)

### 1.1 Seguridad y confidencialidad
1. **Llaves privadas:** nunca las imprimas, copies, pegues en un chat, en un commit, en un log, en un issue ni en el README. No leas ni muestres archivos de llaves ajenos: en la caja de Grok Bot están `ancla-probe/keys/` y `plazo-poc/rewind/keys/` — **no tocar / no mostrar**. **Confirmación de Esteban (10-dic, 3:00 p. m. hora de CR): TODO lo de llaves, secretos, identidades de stellar, fondeo y variables de entorno es de Cursor.** Solo Cursor genera y usa llaves de testnet, con llaves **nuevas**; **las llaves de las pruebas de Grok Bot no se reutilizan ni se transfieren**. Ninguna otra IA (Claude Code, ChatGPT, Claude chat, etc.) tiene tareas que toquen llaves; si una tarea necesita una tx firmada en testnet, la ejecuta Cursor.
   - `stellar keys generate <nombre> --network testnet --fund` (usa friendbot). Para ver solo la dirección pública: `stellar keys address <nombre>`. **Prohibido** `stellar keys show`/`secret` o cualquier comando que imprima el secreto.
   - Guarda cualquier secreto en `.keys/` (en `.gitignore`) con permisos `chmod 700`. En JS, lee el secreto de un archivo o de una variable de entorno y **nunca lo registres en consola**.
   - **Cursor (infra, en la compu de Esteban):** genera las llaves de testnet con `stellar keys generate <nombre> --network testnet` (agrega `--fund` para fondear con Friendbot) y las usa **desde el keystore de stellar** (por defecto `$XDG_CONFIG_HOME/stellar` o `~/.config/stellar`). Los scripts pueden leerlas del keystore en memoria (como `kp(nombre)` del probe, que las carga sin imprimirlas), pero **nunca** deben imprimir el secreto ni usar `stellar keys secret`/`stellar keys show` en la salida. Ver §6.3.
2. **Fondeo solo con friendbot de testnet.** Nada de mainnet ni de fondos reales sin aprobación escrita de Esteban (stretch S-02).
3. **Repo de trabajo público.** Esteban decidió el 10-dic-2026, 3:18 p. m. hora de CR, que https://github.com/Psybre/Ancla.git se queda público. Push a ese repo está permitido. No crees otros repos, gists, issues, PRs, posts, ni subas el código a pastebins, playgrounds o foros.
4. **No vincular** a Esteban, ZEEK ni Dev3pack con el proyecto en nada público ni en el historial de git (nombre/correo de commit, `package.json` `author`, licencias, README, metadatos). Usa el nombre de commit/correo que Esteban indique en T-00; por defecto un seudónimo genérico. [DECIDE ESTEBAN, D-1]
5. **No contactes a nadie** (organizadores, jurado, equipos de Mainspring/TW/OZ, otros participantes). No envíes correos, mensajes ni formularios. Si crees que hace falta, redacta un borrador y entrégaselo a Esteban; **él decide si se envía**.
6. **Búsquedas web: solo genéricas** (p. ej. "soroban webauthn verifier"). No pegues código ni diseño privado del proyecto en buscadores, foros o servicios de IA públicos que no sean las IAs de trabajo de Esteban.
7. **No inventes.** Ni resultados de pruebas, ni enlaces, ni citas, ni números, ni probabilidades de ganar. Si no lo probaste, escribe "no probado". Si no lo pudiste confirmar con una fuente directa, escribe [NO VERIFICADO]. No afirmes que una IA anterior "ya verificó" algo si no hay evidencia en `evidence/`.
8. **No presentes como evidencia** una tx que falló por una causa distinta a la que quieres demostrar (p. ej. footprint incompleto). Una falla on-chain solo cuenta si el **código de error** se leyó en los eventos de diagnóstico (ver §6.4).
9. **Ninguna IA figura como autora ni coautora.** Prohibido `Co-authored-by`, cualquier trailer de IA, y nombrar a Cursor, Claude, ChatGPT, Grok u otra IA en el autor o en el coautor del commit. El autor es solo la identidad que Esteban fijó. Esta regla no se rompe.

### 1.2 Zonas horarias y formato
- Todas las horas en **America/Costa_Rica (UTC-6)**, con la etiqueta "hora de Costa Rica" o "CR". Si un dato trae su propia zona (UTC, Z), conviértelo.
- Enlaces a transacciones: `https://stellar.expert/explorer/testnet/tx/<hash completo>`. Enlaces a contratos: `https://stellar.expert/explorer/testnet/contract/<C...>`.

### 1.3 Cuándo PARAR y preguntar a Esteban (no sigas por tu cuenta)
Detente y reporta (con qué intentaste, qué esperabas, qué pasó, qué propones) si:
- necesitas una **decisión de dueño** (cualquier "D-x" de PLAN §14 sin default o con conflicto);
- hay que **gastar dinero**, usar **mainnet**, crear cuentas o suscripciones;
- hay que **publicar o hacer público** algo, o contactar a alguien;
- sospechas que una **llave se expuso** (en un log, chat o commit): avisa de inmediato; no intentes "arreglarlo" imprimiéndola;
- un resultado **contradice** lo que dice `docs/PLAN.md` (p. ej. una prueba que antes pasaba ahora falla): no lo maquilles; reporta y pide a **ChatGPT o Claude (chat)** una revisión independiente (o a Grok Bot solo si Esteban decide consultarlo, a demanda);
- llevas **más de 45 minutos o 3 intentos** en el mismo bloqueo sin avance medible;
- se mueve una **fecha** (el corte del 14-dic o la entrega).

### 1.4 Si algo falla (protocolo)
1. Reproduce y guarda el comando exacto y el error (sin secretos) en `docs/internal/BLOCKERS.md` con fecha y hora de CR.
2. Revisa la sección de trampas conocidas (§6.5) y la columna "Si falla" de la tarea.
3. Si hay un diagnóstico claro, arréglalo y deja una nota en el commit.
4. Si no, aplica 1.3 (parar y preguntar). **Nunca** "arregles" una prueba cambiando el criterio de aceptación para que pase.

---

## 2. Reparto de roles

Esteban usa (según su perfil): ChatGPT, Claude (chat), Claude Code, Claude Design, Gemini, Microsoft Copilot, Cursor y Command Code. El reparto siguiente **ya incluye la decisión de Esteban del 10-dic (1:51 p. m. hora de CR):** Cursor es dueño de **todo el montaje/infraestructura**; Claude Code se enfoca en código de contratos, tests y scripts de los actos. **Esteban ya no usa a Grok Bot dentro del flujo: solo lo consulta a demanda** (10-dic, 2:58 p. m. hora de CR). Las validaciones independientes las hacen **ChatGPT o Claude (chat)** sobre los enlaces de stellar.expert que reporte Cursor.

| Quién | Rol principal | Qué le toca | Qué NO hace |
|---|---|---|---|
| **Esteban** (humano, dueño) | Decisiones, accesos, video, entrega | Contestar las decisiones D-x; aprobar **una sola vez** `vercel login` (T-27); correr la UI real con su passkey; grabar el video; hacer público el repo y entregar (T-25) con su propia cuenta; aprobar cualquier acción pública | Compartir llaves con ninguna IA; montar repo, llaves o deploys (eso lo hace Cursor) |
| **Claude Code** | Código de contratos Rust/Soroban, tests y scripts de los actos | Contratos (`ancla-account`, política, registro), tests Rust, CI, y **escribir** los scripts de despliegue/setup y de los actos de demo (T-14, T-15). Entrega scripts listos para que **Cursor** los ejecute/despliegue | Ejecutar deploys a testnet o redeploys; generar llaves; gestionar variables de entorno o Vercel; frontend de la UI; escribir el README final |
| **Cursor** (modo agente, con acceso a la terminal de la compu de Esteban) | **Montaje/infra completa** + frontend/UI y cliente passkey | **Infra:** crear el repo local privado y su estructura (T-02); generar llaves testnet con `stellar keys generate --network testnet` (fondeo Friendbot; lee las del keystore de stellar; nunca muestra secretos); deploys de contratos a testnet y redeploy limpio (T-08); ejecutar y mantener los scripts de setup; variables de entorno; proyecto y deploy en Vercel vía Vercel CLI (T-27). **UI:** app web (Vite + TypeScript), pasos de passkey/WebAuthn en el navegador, pantallas de los actos (T-06, T-13). **Evidencia:** reporta los enlaces de stellar.expert de cada tx y corre `scripts/diag.mjs` para leer los códigos de error; **auditoría de secretos** con gitleaks o similar (T-24) | Cambiar contratos sin avisar a Claude Code; imprimir secretos; agregar una base de datos sin justificación |
| **Claude (chat)** | Redacción técnica y narrativa | README (EN + ES), deck, guion del video, `docs/LIMITES.md`, pulir mensajes; **alternativa a ChatGPT** para revisar los enlaces de stellar.expert de las validaciones (T-09, T-17) | Inventar resultados: solo usa `evidence/EVIDENCIA.md` y `docs/PLAN.md` |
| **ChatGPT** | Revisión crítica adversaria y **validación independiente** | Simular al jurado (SDF, OZ, TW, Stellar Chile, Rise In); **revisar los enlaces de stellar.expert/tx que reporte Cursor** (T-09, T-17); **revisión adversarial de la gobernanza** (T-12); **verificación de afirmaciones** del README/deck/guion (T-20); respuestas a preguntas difíciles | Escribir código de contratos; aprobar por su cuenta cambios de alcance |
| **Grok Bot** | **Consultor opcional a demanda** | Solo si Esteban lo consulta: dudas puntuales, segunda opinión. **No es responsable de ninguna tarea** del flujo | Tareas asignadas, deploys, publicar, contactar a alguien |
| **Gemini** | Reserva / segunda opinión independiente | Opcional: revisar traducción EN/ES del README; segunda opinión de preguntas del jurado | Tareas críticas del camino principal |
| **Copilot** | Autocompletado en el editor | Sin tareas propias; apoya dentro de Cursor/VS Code | — |
| **Claude Design** | Diseño visual (opcional) | Opcional: apoyo visual del deck y de la UI | Contenido técnico |
| **Command Code** | Reserva de implementación | Opcional: absorber tests o refactors si Claude Code se satura (T-04, T-15) | Merge sin revisión de Claude Code |

**Por qué este reparto:** Esteban decidió que **Cursor** (modo agente, con la terminal de su compu) es dueño de **todo el montaje/infra**: repo local, llaves testnet, deploys y redeploy limpio, scripts de setup, variables de entorno y Vercel, además de la UI/passkey que ya tenía. **Claude Code** queda enfocado en lo que exige profundidad de código: contratos Rust/Soroban, tests y los scripts de los actos de la demo (que Cursor ejecuta). **La validación independiente** la hace **ChatGPT o Claude (chat)**: revisan los enlaces de stellar.expert/tx que Cursor reporta (estado de la tx, eventos de diagnóstico y código de error). Es lo más práctico porque no requiere que el revisor tenga terminal ni llaves, y la evidencia (enlaces públicos de testnet) es verificable por cualquiera. Redacción y revisión crítica están separadas: quien escribe el README (Claude) no es quien lo revisa ni quien verifica las afirmaciones (ChatGPT).

### 2.1 Cómo se pasan trabajo entre sí (handoff)
- **Canal por defecto 🟡:** Esteban pasa archivos entre IAs (zip sin llaves, o el repo local privado que crea Cursor en la compu de Esteban). El paquete semilla (`ancla-seed.zip`, T-01) ya fue armado por Grok Bot el 10-dic y **Esteban lo copia al repo**. **No hay sincronización automática.**
- **Cada entrega** incluye una nota `docs/internal/handoff/<fecha>-<T-xx>.md` con: qué se hizo, comandos para reproducir, archivos tocados, resultado de los tests, qué falta, riesgos, y los hashes de commit. Plantilla en §8.
- **Una tarea a la vez por archivo:** no dos IAs editan el mismo archivo en paralelo. Si hay duda, el dueño del archivo es el responsable de la tarea (columna "Archivos").
- **Rama:** `main` protegida por convención (solo se integra lo que pasa CI y tiene nota de handoff). Una rama por tarea: `t-05-passkey-signer`.
- **Registro de decisiones:** cualquier decisión (de Esteban o por default) va a `docs/internal/DECISIONES.md` con fecha y hora de CR.

---

## 3. Convenciones del repositorio

### 3.1 Estructura sugerida 🟡 (T-02, Cursor, la crea)
```
ancla/                          # repo PRIVADO hasta T-25
├── AGENTS.md                   # este archivo (INTERNO: no se publica)
├── README.md                   # público al final (T-18)
├── LICENSE                     # D-7
├── Cargo.toml                  # workspace; soroban-sdk = "28.0.0"
├── rust-toolchain.toml         # canal stable + target wasm32v1-none
├── .gitignore                  # incluye .keys/, node_modules/, target/, *.env, app/dist
├── contracts/
│   ├── revocation-registry/    # registro de revocados (v0 → v1 gobernanza)
│   ├── code-pin-policy/        # política OZ para reglas CallContract(target)
│   └── ancla-account/          # cuenta: pins de cuenta + guard + pin de receptor + passkey
├── scripts/
│   ├── lib/                    # helpers JS (firmas, invoke, diag) — ver §6
│   ├── deploy-testnet.mjs      # despliegue idempotente (T-08)
│   ├── act1-mainspring.mjs     # acto 1 (T-14)
│   ├── act2-revocation.mjs     # acto 2 (T-14)
│   ├── act3-trustless-work.mjs # acto 3 (T-15)
│   └── diag.mjs                # extrae códigos de error de los eventos de diagnóstico
├── app/                        # UI (Cursor): Vite + TypeScript (SIN base de datos: el estado vive on-chain)
├── .env.example                # variables de entorno de ejemplo (solo valores PÚBLICOS; Cursor) 
├── vercel.json                 # 🟡 configuración de Vercel (Cursor, T-27)
├── deployments/testnet.json    # direcciones y hashes (sin secretos)
├── evidence/
│   ├── txlog.jsonl             # bitácora de txs (una línea JSON por tx)
│   └── EVIDENCIA.md            # tabla humana de pruebas con enlaces
├── docs/
│   ├── LIMITES.md  DEMO.md  PITCH.md          # candidatos a publicarse (sin datos personales)
│   └── internal/                              # NO se publica: PLAN.md, DECISIONES.md, BLOCKERS.md, handoff/
├── .keys/                      # NO se versiona; chmod 700. Llaves principales: keystore de stellar (Cursor)
└── .github/workflows/ci.yml    # 🟡 build + test (T-02b)
```

### 3.2 Versiones fijadas (usadas en las pruebas del 10-dic; no las cambies sin avisar)
| Pieza | Versión |
|---|---|
| stellar-cli | 30.0.1 (con stellar-xdr 30.0.0) |
| Rust | stable (en la caja: rustc 1.100.1, cargo 1.100.1); target `wasm32v1-none` |
| soroban-sdk | 28.0.0 |
| OpenZeppelin stellar-contracts (`stellar-accounts`) | 0.8.0, commit `1f88887` (4-dic-2026) |
| Mainspring (`mainspring-contracts`) | commit `e16cbf9` (v0.1, sin auditar) |
| `@stellar/stellar-sdk` (JS) | 17.5.0 |
| Node | 24.x (en la caja: v24.22.3) |
| Red | Stellar testnet. El plan del 10-dic habla de protocolo 28. A las 3:45 p. m. CR de ese día, `stellar network info --network testnet` reportó Protocol Version 30. RPC `https://soroban-testnet.stellar.org`; passphrase `Test SDF Network ; September 2015` |

[NO VERIFICADO] si `stellar-accounts` 0.8.0 está publicado en crates.io: el probe usó el repo de OZ clonado y los contratos de Ancla vivían **dentro** del workspace de OZ (`examples/ancla/*`). Para el repo propio, T-02 debe resolver la dependencia con `git = "...", rev = "1f88887"` o con un submódulo/vendor, y documentar lo que funcione.

### 3.3 Nombres, errores y estilo
- Crates: `ancla-account`, `ancla-code-pin-policy`, `ancla-revocation-registry`. Contratos Rust con `#![no_std]`.
- **Códigos de error: no los renumeres.** La política usa 1–8; la cuenta 101–112 (tabla en PLAN §4.5). 🟡 El registro con gobernanza usa 201 en adelante. Cada código nuevo se agrega con su test y se documenta en `docs/PLAN.md` §4.5.
- Funciones de administración de la cuenta: `current_contract_address().require_auth()` (auto-auth); nunca `require_auth` de una dirección arbitraria para cambiar pins.
- **Nunca** guardar revocaciones ni pins en storage `temporary`. Pins y registro: `persistent` o `instance` con `extend_ttl`.
- Commits pequeños en inglés, formato `T-05: add webauthn verifier test`. Sin datos personales.
- Formato: `cargo fmt`, `cargo clippy -- -D warnings`; JS con Prettier por defecto.

### 3.4 Tests obligatorios (mínimo)
1. **Un test por cada código de error** de PLAN §4.5 (positivo y el caso que lo dispara). Los marcados "no probado on-chain" en la tabla deben tener al menos un test **local** (soroban-sdk testutils).
2. **Integración con Mainspring (local):** A→B con tag, el chequeo pasa antes y falla después; downgrade a un hash antiguo/revocado falla. (El probe lo hizo con contratos nativos de Spring y tipjar como Wasm: `ancla-probe/ancla_probe.rs`, ver README de esa carpeta.)
3. **Bypass:** regla alterna sin política + pin de cuenta ⇒ bloqueado con 102; y control sin pin ⇒ el bypass funciona (para documentar el límite).
4. **TW receptor fijado:** sin pin 107; código cambió 109; revocado 110; re-fijar y release OK (con un escrow simulado o con el wasm oficial de TW descargado, ver §6.6).
5. **Passkey:** verificación WebAuthn con vectores generados por software; y un test negativo (firma inválida ⇒ el verifier devuelve falso y la auth falla).
6. **Gobernanza del registro (Día 3):** autorrevocación, suspensión 1-de-N con vencimiento, revocación M-de-N, intentos no autorizados, y que la autorrevocación no afecta a otros publicadores.
7. **CI** corre `cargo test --workspace` y compila los wasm; los scripts de testnet **no** corren en CI (usan red y llaves).

### 3.5 Cómo correr en testnet y registrar txs
- Todo script de testnet usa `scripts/lib/` (derivado de `js/lib.mjs` del probe) y **escribe una línea JSON en `evidence/txlog.jsonl` por tx**: `{t, label, hash, status, ledger, feeCharged, resources, ret}`.
- `evidence/EVIDENCIA.md` es la tabla humana: `| fecha y hora CR | acto/paso | qué se probó | esperado | real | tx (enlace completo) | quién |`.
- Después de cualquier fallo "esperado" (bloqueo), corre `node scripts/diag.mjs <hash>` y pega el `contractCode` obtenido. Sin código verificado, la fila se marca "no confirmado".
- Los despliegues escriben `deployments/testnet.json` (direcciones, hashes de Wasm, fecha). No contiene secretos.

### 3.6 Definition of Done (DoD) de cualquier tarea
- [ ] Cumple su **criterio de aceptación** (verificable con un comando o una tx).
- [ ] Tests nuevos/actualizados pasan localmente; `cargo fmt`/`clippy` limpios si hay Rust.
- [ ] Evidencia registrada (`txlog.jsonl` y `EVIDENCIA.md`) si hubo testnet.
- [ ] Sin secretos en el diff (escanear con `git diff` y buscar `S[A-Z2-7]{55}` en archivos nuevos).
- [ ] Nota de handoff escrita (§8) y `docs/PLAN.md` actualizado si cambió algo del diseño o un número.
- [ ] Nada público, nada de datos personales.
- [ ] Si hay dudas o decisiones pendientes, anotadas en `docs/internal/DECISIONES.md`.

---
### 3.7 Montaje/infra: quién hace qué y notas (decisión de Esteban, 10-dic 1:51 p. m. hora de CR)
- **Cursor es dueño de todo el montaje/infra:** repo local privado y estructura (T-02), entorno y llaves de testnet (T-26), deploys de contratos a testnet y redeploy limpio (T-08, T-16), ejecución de los scripts de setup y de los actos, variables de entorno y Vercel (T-27). Cursor trabaja en **modo agente con acceso a la terminal de la compu de Esteban**.
- **Claude Code** se enfoca en **código de contratos Rust/Soroban, tests y scripts de los actos de la demo**. Escribe los scripts; **Cursor los ejecuta y despliega**. Si un script falla por código, Cursor se lo reporta a Claude Code.
- **Validación independiente:** ChatGPT o Claude (chat) revisan los enlaces de stellar.expert/tx que reporte Cursor (y `EVIDENCIA.md`). Cursor además puede verificar por RPC y con `scripts/diag.mjs`. Grok Bot solo a demanda.
- **Llaves, secretos, identidades de stellar, fondeo y variables de entorno: solo Cursor** (confirmación de Esteban). Llaves **nuevas** de testnet con `stellar keys generate <nombre> --network testnet` (con `--fund` para Friendbot), leídas del **keystore de stellar**; redeploy limpio con esas llaves nuevas. **Las llaves de las pruebas de Grok Bot no se reutilizan ni se transfieren** (quedan en su caja, no tocar / no mostrar). Nunca se imprimen secretos ni se usa `stellar keys secret`/`show` hacia la salida.
- **Base de datos: Ancla NO necesita base de datos.** El estado (pins, registro de revocación, reglas de la smart account, escrows) vive **on-chain**. **No se agrega una base de datos** (ni en local ni en Vercel) sin justificación y sin aprobación de Esteban.
- **Vercel:** el deploy deja una **URL pública**. Recomendación: hacerlo en los **últimos días** (17–18-dic) o activar **Deployment Protection** en previews. Esteban dijo que no le preocupa tanto la exposición ("es una hacka"): es una recomendación, **no un bloqueo**. Solo variables públicas `VITE_*`; ningún secreto.
- **WebAuthn y dominio:** el `rpId` de la passkey depende del dominio; una passkey creada en `localhost` no sirve en la URL de Vercel.

---

## 4. Calendario de tareas (resumen)

Hoy: jueves **10-dic-2026**. Las fechas son 🟡 propuesta; el corte del 14-dic y la entrega del 20-dic sí son los plazos reales del proyecto.

| Fecha (CR) | Tareas | Responsables |
|---|---|---|
| Jue 10-dic (tarde) | T-00, T-01 | Esteban (T-01 ✅ hecho por Grok Bot hoy: `ancla-seed.zip`; Esteban lo copia al repo) |
| Vie 11-dic (Día 2) | T-02, T-03, T-04, T-05, T-06, T-07, T-08, T-09, T-26 | Cursor (infra: T-02 repo, T-08 deploy, T-26 entorno), Claude Code (código/scripts), ChatGPT o Claude chat (validación T-09) |
| Sáb 12-dic (Día 3) | T-10, T-11, T-12 | Claude Code, ChatGPT (revisión adversarial T-12) |
| Dom 13-dic (Día 4) | T-13, T-14, T-15 | Cursor (UI + ejecuta scripts), Claude Code (escribe scripts de los actos) |
| **Lun 14-dic CORTE** | T-16, T-17 | Esteban + Cursor (redeploy limpio del ensayo) + Claude Code (bloqueadores de código); ChatGPT o Claude chat (validación T-17) |
| Mar 15-dic (Día 5) | T-18, T-19, T-20 | Claude (README, deck), ChatGPT (verificación de afirmaciones T-20) |
| Mié 16-dic | T-21, T-22 | ChatGPT, Esteban |
| Jue 17 – vie 18-dic | T-23, T-24, T-27 | Claude Code/Cursor/Claude; Cursor (auditoría de secretos T-24 con gitleaks; Vercel T-27, últimos días); Esteban (checklist manual T-24) |
| Sáb 19-dic | T-25 | Esteban |
| Dom 20-dic | Reserva (cierre 8:59 p. m. hora de CR) | — |

Dependencias principales: `T-00 → T-01 → T-02 (Cursor: repo + estructura) → {T-03, T-04, T-05, T-26}`; `T-05 → T-06, T-07`; `{T-03, T-05, T-07, T-26} → T-08 (Cursor: script escrito por Claude Code + ejecución y redeploy) → T-09 (ChatGPT o Claude chat: validación independiente sobre enlaces de stellar.expert)`; `T-03 → T-10 → T-11 → T-12` (T-12: ChatGPT); `{T-08, T-11} → T-14 → T-13 (T-13 también depende de T-06)`; `T-14 → T-15`; todo → `T-16 → T-17` (go/no-go) → `T-18…T-24` → `T-25`; `T-27` (Vercel) depende de `T-13, T-26` y se hace en los **últimos días** (17–18-dic). **T-26 y T-27 son tareas nuevas** (infra: entorno/llaves y Vercel).

---

## 5. Tareas

Formato de cada tarea: **Responsable · Depende de · Archivos · Pasos · Comandos · Criterio de aceptación · Entrega al siguiente · Si falla · Prompt para copiar y pegar.**
En los prompts, la IA no ve este archivo a menos que Esteban se lo adjunte: **adjunta siempre `AGENTS.md` y `docs/PLAN.md`** (y los archivos que la tarea indique).

---

### T-00 — Confirmaciones de Esteban y repo privado
- **Responsable:** Esteban. **Depende de:** nada. **Cuándo:** hoy 10-dic.
- **Archivos:** `docs/internal/DECISIONES.md` (se crea), repo de Esteban https://github.com/Psybre/Ancla.git (Cursor lo prepara en local en T-02; no tocar el remoto sin aprobación de Esteban).
- **Pasos:**
  1. Confirmar que quedaste **inscrito** en Build Your Bridge y que tu perfil de **Stellar Passport** existe (D-2). El registro cerró entre el 7 y el 9-dic: si no estás inscrito, **avisa de inmediato**: cambia todo el plan.
  2. Decidir D-1 (cuenta/organización donde vive el repo privado y qué nombre/correo usan los commits). Default: tu cuenta personal, repo **privado**, commits con identidad genérica; la identidad real se vincula solo en T-25.
  3. Decidir la carpeta y la cuenta/identidad del repo (D-1). **El repo local privado y su estructura los crea Cursor** (T-02), en tu compu. **No** compartir llaves.
  4. Responder D-3…D-8 (o aceptar los defaults de PLAN §14) en `docs/internal/DECISIONES.md`, con fecha y hora de CR.
  5. Copiar el paquete semilla `ancla-seed.zip` (T-01, ya hecho) al repo `Psybre/Ancla` (dentro de `reference/poc/`), o dejar que Cursor lo haga en T-02.
  6. Permitir que Cursor (modo agente, con tu terminal) verifique/instale en tu compu Rust stable + target `wasm32v1-none`, stellar-cli 30.0.1 y Node 24 (T-26). Cuando llegue Vercel (T-27), aprobar **una sola vez** `vercel login`.
- **Comandos:**
  ```bash
  rustup target add wasm32v1-none
  stellar --version        # debe decir 30.0.1
  node --version           # v24.x
  ```
- **Criterio de aceptación:** `docs/internal/DECISIONES.md` tiene respuestas (o defaults aceptados) para D-1, D-2, D-3 y D-8; Cursor tiene permiso para crear el repo local privado (T-02) y montar el entorno (T-26).
- **Entrega:** a Cursor (para T-02 y T-26): el paquete semilla, la ruta/identidad de commits del repo `Psybre/Ancla` y el canal de traspaso.
- **Si falla:** si no estás inscrito (D-2), no sigas con T-02: avisa para replantear.
- **Prompt:** no aplica (tarea humana).

---

### T-01 — Paquete semilla sin llaves — ✅ HECHO (10-dic-2026, por Grok Bot)
- **Responsable:** ✅ hecho por Grok Bot el 10-dic-2026 (2:58 p. m. hora de CR). **Esteban lo copia al repo** `Psybre/Ancla` (o se lo pasa a Cursor para que lo haga en T-02). No queda ninguna acción pendiente de Grok Bot.
- **Archivo:** `ancla-seed.zip`. Contenido:
  - raíz: `AGENTS.md`, `PLAN.md`;
  - `reference/poc/README.md`: dice que es un **prototipo probado en testnet, no código final**, y cómo usarlo como referencia;
  - `reference/poc/contracts/ancla/`: los 5 contratos Rust del prototipo (`revocation-registry`, `code-pin-policy`, `pinned-account`, `code-guard-account`, `receiver-pin-account`);
  - `reference/poc/contracts/mainspring/`: Spring, factory, crate `mainspring-instance`, `tipjar-v1/v2`, `ancla_probe.rs`, Cargo del workspace;
  - `reference/poc/scripts/`: scripts JS del probe (`lib.mjs`, `twlib.mjs`, `setup.mjs`, `tests.mjs`, `diag*.mjs`, `tw10/14/16.mjs`…) y `package.json`;
  - `reference/poc/upstream-cargo-files/oz/`: Cargo del workspace de OZ, `packages/accounts` y los verifiers de ejemplo (ed25519, webauthn);
  - `reference/poc/reports/`: `dia1-testnet.md`, `trustless-work.md`, `tw-receptor-fijado.md`, `ancla-v2-verificacion.md`.
- **Excluido:** `keys/`, `target/`, `node_modules/`, `state.json`, `tw-state.json`, `txlog.jsonl` y logs. Escaneo de secretos: ver `reference/poc/README.md`.
- **Criterio de aceptación:** ✅ el zip abre; contiene los contratos, scripts, informes, `AGENTS.md` y `PLAN.md`; 0 llaves secretas de Stellar (`S[A-Z2-7]{55}`).
- **Entrega:** Esteban → Cursor (T-02) y Claude Code (T-02b, T-03). **Los scripts usan rutas absolutas de la caja de Grok Bot** (`/workspace/hackathon-db/...`): hay que parametrizarlas (ver el README de `reference/poc/`).

---

### T-02 — Repo local privado y estructura del proyecto (infra)
- **Responsable:** **Cursor** (montaje/infra). **Depende de:** T-00 (permiso de Esteban sobre la carpeta/identidad de commits), T-01 (paquete semilla). **Cuándo:** 11-dic, mañana.
- **Archivos:** repo `ancla/` con la estructura de §3.1; `.gitignore`, `.env.example` (solo variables públicas), `docs/internal/PLAN.md`, `AGENTS.md`, y el semilla descomprimido en `seed/` (fuera de git o ignorado).
- **Pasos:**
  1. En la compu de Esteban, crear la carpeta del repo local privado `ancla/` y `git init` (**sin remoto público**; no hacer push). Configurar la identidad de commits según D-1 (por defecto un seudónimo genérico, sin datos personales).
  2. Crear la estructura de carpetas de §3.1: `contracts/`, `scripts/lib/`, `app/`, `deployments/`, `evidence/`, `docs/`, `docs/internal/`, `docs/internal/handoff/`. **No** crear base de datos ni carpetas de base de datos: **Ancla no necesita base de datos; el estado vive on-chain** (ver §3.7).
  3. `.gitignore`: `.keys/`, `target/`, `node_modules/`, `*.env`, `.env.*` (excepto `.env.example`), `app/dist`, `.vercel/`, `.keys-stellar/`.
  4. Descomprimir `ancla-seed.zip` **fuera** del repo (o en `seed/` ignorado) y verificar con el escaneo de llaves (`rg -n "S[A-Z2-7]{55}" .`) que no hay secretos.
  5. Copiar `PLAN.md` a `docs/internal/PLAN.md` y `AGENTS.md` a la raíz (**ambos internos**).
  6. Crear `.env.example` con **solo** valores públicos: `STELLAR_NETWORK=testnet`, `STELLAR_RPC_URL=https://soroban-testnet.stellar.org`, `STELLAR_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"`, nombres de identidades (`ANCLA_ADMIN_IDENTITY=ancla-admin`…), direcciones de contratos (se llenan tras T-08). **Ningún secreto** en `.env.example` ni en variables `VITE_*` (estas se incluyen en el bundle del navegador).
  7. Primer commit `T-02: repo structure` y nota de handoff para Claude Code (T-02b).
- **Comandos:**
  ```bash
  mkdir ancla && cd ancla && git init
  mkdir -p contracts scripts/lib app deployments evidence docs/internal/handoff
  rg -n "S[A-Z2-7]{55}" . ; echo "coincidencias (1 = ninguna): $?"
  ```
- **Criterio de aceptación:** el repo local existe, sin remoto público, con la estructura de §3.1 y `.gitignore`; el escaneo de llaves da 0 coincidencias; `docs/internal/PLAN.md` y `AGENTS.md` están en su lugar; `.env.example` sin secretos.
- **Entrega:** repo local + nota `docs/internal/handoff/<fecha>-T-02.md` a Claude Code (T-02b) y a T-26.
- **Si falla:** si la carpeta o la identidad de commits no están claras, preguntar a Esteban (D-1); no crees un remoto en GitHub sin su aprobación.
- **Prompt (Cursor):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Cursor. Tarea T-02 (AGENTS.md §5): en la compu de Esteban crea el repo local privado `ancla` (git init, sin remoto público) con la estructura de §3.1 y el .gitignore indicado. Descomprime ancla-seed.zip fuera del repo y verifica con el escaneo de llaves que no hay secretos. Copia PLAN.md a docs/internal/PLAN.md y AGENTS.md a la raíz. Crea .env.example solo con valores públicos. No agregues base de datos: Ancla no la necesita (estado on-chain). No generes llaves todavía (eso es T-26). Entrega nota de handoff.
  ```

---

### T-02b — Workspace Rust: dependencias fijadas, build y CI
- **Responsable:** Claude Code. **Depende de:** T-02 (repo y estructura creados por Cursor). **Cuándo:** 11-dic, mañana.
- **Archivos:** `Cargo.toml`, `rust-toolchain.toml`, `contracts/*/Cargo.toml`, `contracts/*/src/lib.rs` (copiados del semilla), `.github/workflows/ci.yml`.
- **Pasos:**
  1. Trabajar sobre el repo local que Cursor creó en T-02. Crear el workspace Rust en la raíz del repo con los tres crates (base: `seed/contracts-probe/`): `ancla-revocation-registry`, `ancla-code-pin-policy` y `ancla-account` (este último parte de `receiver-pin-account`, que ya incluye pins de cuenta + guard + pin de receptor).
  2. Resolver las dependencias **fuera** del workspace de OZ: `stellar-accounts` (OZ 0.8.0, commit `1f88887`) y `soroban-sdk = 28.0.0`. Si no se puede por crates.io [NO VERIFICADO], usar `git = "https://github.com/OpenZeppelin/stellar-contracts", rev = "1f88887"` o un submódulo. **Documentar** en `docs/internal/DECISIONES.md` lo que funcionó.
  3. Compilar los tres wasm y registrar sus tamaños (referencia del probe: cuenta 47.564 bytes el día 1; `receiver-pin-account` 50.782 bytes).
  4. Verificar el `.gitignore` de Cursor y crear `.github/workflows/ci.yml` (🟡: `cargo fmt --check`, `cargo clippy`, `cargo build --target wasm32v1-none --release`, `cargo test --workspace`).
  5. (Ya hecho por Cursor en T-02) Confirmar que `docs/internal/PLAN.md` y `AGENTS.md` existen; no los muevas. **Ambos son documentos INTERNOS**: contienen estrategia privada, reglas de confidencialidad y nombres de organizaciones que no deben salir en el repo público (ver T-24/T-25: se publica desde un snapshot limpio que los excluye). En los prompts, `docs/PLAN.md` se refiere a ese archivo (`docs/internal/PLAN.md`).
- **Comandos:**
  ```bash
  cargo build --workspace --target wasm32v1-none --release
  cargo test --workspace
  ls -l target/wasm32v1-none/release/*.wasm
  ```
  (El probe usó `cargo build --target wasm32v1-none --release -p <crate>`; para Mainspring su README del probe pide `export SOROBAN_SDK_BUILD_SYSTEM_SUPPORTS_SPEC_SHAKING_V2=1`.)
- **Criterio de aceptación:** los 3 wasm compilan; `cargo test --workspace` termina sin error (aunque haya pocos tests aún); CI definido; `git status` limpio y sin llaves.
- **Entrega:** commit `T-02b` en la rama `main` + nota de handoff con tamaños de wasm y la forma final de resolver OZ.
- **Si falla:** la resolución de OZ es el riesgo conocido: si en 45 minutos no compila fuera del workspace de OZ, usar el submódulo y avisar; como último recurso, mantener los contratos dentro de un fork privado de OZ (`examples/ancla/*`), **sin hacerlo público**, y decirlo a Esteban.
- **Prompt (Claude Code):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude Code. Tarea T-02b (AGENTS.md §5): sobre el repo local privado que Cursor creó en T-02, configura el workspace Rust con los crates ancla-revocation-registry, ancla-code-pin-policy y ancla-account tomando como base los contratos de ancla-seed.zip (contracts-probe/). Fija soroban-sdk 28.0.0 y OpenZeppelin stellar-accounts 0.8.0 (commit 1f88887). Haz que compile para wasm32v1-none, que pase `cargo test --workspace`, verifica el .gitignore y agrega un CI mínimo. No cambies el comportamiento de los contratos ni renumeres errores. Entrega una nota docs/internal/handoff/ con tamaños de wasm y cómo resolviste la dependencia de OZ.
  ```

---

### T-03 — Consolidar `ancla-account` y probar cada error (101–112)
- **Responsable:** Claude Code. **Depende de:** T-02b. **Cuándo:** 11-dic.
- **Archivos:** `contracts/ancla-account/src/lib.rs`, `contracts/ancla-account/src/test.rs`.
- **Pasos:**
  1. Mantener el contrato del prototipo: constructor `__constructor(name: String, signers: Vec<Signer>, policies: Map<Address, Val>, registry: Address)` (crea la regla Default 0), funciones `set_account_pin(target, hash)`, `account_pins()`, `set_guard(fns, allowed)`, `guard()`, `pin_receiver(escrow, expected_hash)`, `receiver_pins()`, y `__check_auth` con el **orden**: guard → pins de receptor → pins de cuenta → `do_check_auth`. **No cambies códigos de error ni su orden semántico.**
  2. 🟡 Agregar una vista `resolved_hash(target: Address) -> Option<BytesN<32>>` (devuelve el hash Wasm resuelto hoy, para la UI) y eventos `pinned`, `receiver_pinned`, `guard_set`.
  3. Escribir tests (testutils de soroban-sdk) que disparen **cada** código 101–112 al menos una vez, más los caminos felices. Para simular un destino que cambia de código, usar la técnica del probe con Mainspring (ver T-04) o dos Wasm distintos cuando no haga falta CAP-85.
  4. Verificar que el orden de chequeo y el `require_auth` de las funciones administrativas es el del prototipo (`current_contract_address().require_auth()`).
- **Comandos:** `cargo test -p ancla-account`
- **Criterio de aceptación:** `cargo test -p ancla-account` verde con ≥ 12 tests de error (101–112) y ≥ 3 de camino feliz; el wasm resultante compila; no hay cambios en el contrato que alteren el comportamiento observado en testnet (los scripts `tw14`/`tw16` del semilla deben seguir funcionando contra este wasm; lo confirma T-09).
- **Entrega:** commit y nota de handoff con la tabla "código → test que lo dispara".
- **Si falla:** si un código (p. ej. 111 `RcvNotContract`) no se puede disparar en testutils, documenta por qué y márcalo "no cubierto" en `docs/LIMITES.md`; no lo borres.
- **Prompt (Claude Code):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude Code. Tarea T-03 (AGENTS.md §5): consolida el contrato ancla-account (pins de cuenta + guard + pin de receptor de Trustless Work) preservando su comportamiento y los códigos de error 101–112 de docs/PLAN.md §4.5. Agrega la vista resolved_hash(target) y los eventos indicados. Escribe un test local por cada código de error y los caminos felices. No toques el orden de chequeo de __check_auth. Entrega nota de handoff con la tabla código→test.
  ```

---

### T-04 — Tests de la política y del registro, e integración con Mainspring
- **Responsable:** Claude Code (reserva: Command Code). **Depende de:** T-02b. **Cuándo:** 11-dic.
- **Archivos:** `contracts/code-pin-policy/src/test.rs`, `contracts/revocation-registry/src/test.rs`, `contracts/ancla-account/src/test_mainspring.rs`.
- **Pasos:**
  1. Política `code-pin-policy`: un test por cada código 1–8 (`NotInstalled`, `WrongContext`, `CodeChanged`, `Revoked`, `MissingSigner`, `NotWasm`, `AlreadyInstalled`, `OnlyCallContract`), más `repin` y `get_pin`.
  2. Registro: `revoke` solo admin; es append-only (no hay `unrevoke`); `is_revoked`; evento `revoked`.
  3. Integración con Mainspring (local): repetir el patrón de `ancla_probe.rs` (Spring nativo, tipjar v1/v2 como Wasm): antes del cambio de tag el chequeo pasa; después falla; downgrade a un hash antiguo y revocado falla; en la **misma invocación**: llamada → cambio de tag → llamada = A y luego B (prueba p1 del probe). Dependencia de Mainspring: `git` con `rev = "e16cbf9"` como dev-dependency, o el enfoque de copiar `ancla_probe.rs` al repo de Mainspring clonado (ver README de `mainspring-probe/`).
  4. Bypass: regla alterna sin política (el signer del agente en dos reglas) ⇒ solo con pin de cuenta queda bloqueado (102); sin pin pasa (documentar como límite).
- **Comandos:** `cargo test --workspace`
- **Criterio de aceptación:** todos los tests de 1–8 y los de integración pasan; el test de bypass demuestra ambos lados (pasa sin pin de cuenta, falla con pin de cuenta).
- **Entrega:** commit + nota con la tabla código → test.
- **Si falla:** si Mainspring no se deja usar como dev-dependency, copiar el enfoque del probe y documentarlo; no bloquear el resto.
- **Prompt (Claude Code):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude Code. Tarea T-04 (AGENTS.md §5): escribe los tests de ancla-code-pin-policy (errores 1–8), de ancla-revocation-registry (append-only) y los tests de integración con Mainspring (cambio de tag A→B, downgrade, misma invocación) y el test de bypass por regla alterna (101/102). Usa Mainspring en el commit e16cbf9. Reporta cuáles códigos quedan sin cubrir y por qué.
  ```

---

### T-05 — Lado contrato del signer passkey (WebAuthn)
- **Responsable:** Claude Code. **Depende de:** T-02b. **Cuándo:** 11-dic.
- **Archivos:** `contracts/webauthn-verifier/` (copiar del ejemplo de OZ `examples/multisig-smart-account/webauthn-verifier`), `contracts/ancla-account/src/test_passkey.rs`, `scripts/lib/webauthn-vectors.mjs`.
- **Pasos:**
  1. Añadir el crate `webauthn-verifier` (implementa `Verifier` con `key_data` = clave pública secp256r1 sin comprimir de 65 bytes + credential id, y `sig_data` = XDR de `WebAuthnSigData{signature: BytesN<64>, authenticator_data: Bytes, client_data: Bytes}`).
  2. **Leer** `packages/accounts/src/verifiers/webauthn.rs` y `smart_account/storage.rs` de OZ (commit `1f88887`) y documentar en `docs/internal/DECISIONES.md` exactamente: (a) qué 32 bytes se pasan al verifier como `signature_payload`; (b) cómo se calcula el `challenge` esperado en `clientDataJSON`; (c) si la firma debe estar normalizada (low-S) o no [NO VERIFICADO: confirmarlo en el código].
  3. Escribir en JS (`webauthn-vectors.mjs`) un generador de vectores **por software** (clave P-256 con `crypto` de Node, `authenticatorData` y `clientDataJSON` construidos a mano, firma sobre `authenticatorData ‖ sha256(clientDataJSON)`), para usarlo en tests Rust y en CI sin navegador.
  4. Test Rust: una cuenta Ancla cuyo firmante dueño es `Signer::External(webauthn_verifier, key_data)`; una regla de agente; auth completa con `do_check_auth` y ancla checks.
  5. Medir instrucciones (CPU) del `__check_auth` con firma WebAuthn + checks de Ancla. Reportar el número en `evidence/EVIDENCIA.md` como **medición local** (no de red).
  6. Test negativo: firma inválida o `challenge` distinto ⇒ falla.
- **Comandos:** `cargo test -p ancla-account test_passkey -- --nocapture`
- **Criterio de aceptación:** test positivo y negativo pasan; documento de decisiones con (a), (b), (c); número de instrucciones medido y registrado.
- **Entrega:** vectores (`webauthn-vectors.mjs` + JSON de ejemplo) a Cursor (T-06) y a T-07; nota de handoff con (a), (b), (c).
- **Si falla:** si el costo de WebAuthn + Ancla se acerca al límite (400 M de instrucciones por tx en testnet; el probe usaba ~4–5 M sin WebAuthn), avisar a Esteban antes de seguir; no recortar chequeos para que quepa.
- **Prompt (Claude Code):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude Code. Tarea T-05 (AGENTS.md §5): integra el verifier WebAuthn de OpenZeppelin (ejemplo multisig-smart-account/webauthn-verifier del commit 1f88887) con ancla-account. Primero LEE el código de OZ y documenta qué bytes forman el challenge y qué formato de firma exige; después escribe el generador de vectores por software en JS, el test positivo/negativo en Rust y mide el costo en instrucciones. No inventes el formato: confírmalo en el código.
  ```

---

### T-06 — Cliente passkey en el navegador
- **Responsable:** Cursor. **Depende de:** T-02, T-05 (vectores y formato del challenge). **Cuándo:** 11–12-dic.
- **Archivos:** `app/` (Vite + TypeScript), `app/src/passkey.ts`, `app/src/auth-payload.ts`, `app/src/passkey.test.ts`.
- **Pasos:**
  1. Crear la app `app/` con Vite + TypeScript e instalar `@stellar/stellar-sdk@17.5.0`.
  2. `createPasskey()`: `navigator.credentials.create` con algoritmo ES256 (alg −7), extraer la clave pública P-256 sin comprimir (65 bytes) y el credential id; devolver `key_data = pubkey(65) ‖ credentialId`. Contexto seguro requerido (HTTPS o `localhost`); definir `rpId` y documentarlo.
  3. `signPayload(challenge32)`: `navigator.credentials.get` con el challenge exacto definido en T-05 (a); convertir la firma DER a 64 bytes `r‖s` (y normalizar low-S **solo si T-05 (c) lo exige**); armar `WebAuthnSigData` y su XDR.
  4. `auth-payload.ts`: construir el `AuthPayload` (`context_rule_ids` por contexto y `signers` con `External(verifier, key_data) → sig_data`), usando la receta de PLAN §4.7 como base.
  5. Tests unitarios que, con los vectores de T-05, produzcan exactamente el `AuthPayload` esperado (comparación byte a byte con los fixtures).
- **Comandos:**
  ```bash
  cd app && npm install && npm run dev      # localhost
  npm test
  ```
- **Criterio de aceptación:** (a) los tests unitarios con vectores de T-05 pasan; (b) en el navegador de Esteban se crea un passkey y se firma un challenge de prueba sin error; (c) el `AuthPayload` producido es aceptado por el verifier on-chain (se confirma en T-09 y T-16).
- **Entrega:** `app/src/passkey.ts` y `auth-payload.ts` + nota con cómo correrlo; a Claude Code (T-07, T-08) y a quien valide T-09 (ChatGPT o Claude chat).
- **Si falla:** si el formato no coincide con el verifier, **no inventes un parche**: compara contra los vectores de T-05 y pide a Claude Code revisar (a), (b), (c). Si WebAuthn no funciona en el navegador (permisos, plataforma), probar con otro navegador/dispositivo de Esteban y reportar.
- **Prompt (Cursor):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Cursor. Tarea T-06 (AGENTS.md §5): crea la app Vite+TypeScript en app/ con el cliente passkey: createPasskey() (ES256, clave P-256 de 65 bytes + credential id), signPayload() y la construcción del AuthPayload de una smart account de OpenZeppelin con el verifier WebAuthn. Usa @stellar/stellar-sdk@17.5.0 (nota: en esa versión el XDR usa propiedades, no métodos). Los bytes exactos del challenge y el formato de firma están en la nota de handoff de T-05: no los asumas. Escribe tests con los vectores de T-05 y deja claro cómo correrlo en localhost.
  ```

---

### T-07 — Firmante passkey por software en scripts, `valid_until` y expiración
- **Responsable:** Claude Code. **Depende de:** T-03, T-05. **Cuándo:** 11-dic.
- **Archivos:** `scripts/lib/passkey-signer.mjs`, `scripts/lib/*.mjs` (derivados de `js/lib.mjs` y `js/twlib.mjs`), `contracts/ancla-account/src/test_expiry.rs`.
- **Pasos:**
  1. Portar los helpers del probe (`lib.mjs`: `invoke`, `smartSigner`, `diag`) a `scripts/lib/` y quitar rutas absolutas. **Sin imprimir secretos.**
  2. `passkey-signer.mjs`: firmante que emula un passkey por software (usa los vectores de T-05) para scripts y CI.
  3. Regla del agente con `valid_until = Some(ledger)` (OZ `add_context_rule(..., valid_until, ...)`): test local de que, pasado el ledger, la auth falla (anotar el código de error de OZ que salga: `PastValidUntil` aplica **al crear** una regla, no al usarla; el comportamiento al usarla hay que **observarlo** [NO VERIFICADO]).
  4. Preparar el script para que **Cursor** lo ejecute en testnet (con T-08): una tx del agente autorizada con el firmante passkey por software. Claude Code **no** ejecuta nada en testnet ni toca llaves.
- **Criterio de aceptación:** test local de expiración pasa; cuando Cursor ejecute el script en testnet, autoriza una tx con el signer passkey por software y deja la línea en `txlog.jsonl`; el código de error de expiración observado queda documentado.
- **Entrega:** `scripts/lib/` utilizable por T-08, T-14, T-15.
- **Si falla:** revisar el formato del challenge (T-05 (a)(b)).
- **Prompt (Claude Code):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude Code. Tarea T-07 (AGENTS.md §5): porta los helpers de js/lib.mjs y js/twlib.mjs del paquete semilla a scripts/lib/, agrega un firmante passkey por software basado en los vectores de T-05, y añade valid_until a la regla del agente con tests de expiración. Documenta el error real observado al expirar (no asumas el código).
  ```

---

### T-26 — Entorno de desarrollo, llaves testnet y variables de entorno (infra) — NUEVA
- **Responsable:** **Cursor** (modo agente, en la compu de Esteban). **Depende de:** T-00, T-02. **Cuándo:** 11-dic, mañana.
- **Archivos:** keystore de stellar de la compu de Esteban (fuera del repo); `.env.example` (público) y `.env.local` (local, ignorado por git; solo valores públicos y **nombres** de identidades); `docs/internal/handoff/<fecha>-T-26.md`.
- **Pasos:**
  1. Verificar/instalar herramientas con las versiones fijadas (§3.2): Rust stable + `wasm32v1-none`, stellar-cli **30.0.1**, Node 24.x. Anotar las versiones reales en la nota de handoff.
  2. Configurar la red testnet en stellar-cli si hace falta (`stellar network --help` para ver los subcomandos de tu versión).
  3. **Generar llaves de testnet** con `stellar keys generate <nombre> --network testnet` (agregar `--fund` para fondear con **Friendbot**): identidades `ancla-admin`, `ancla-guardian`, `ancla-owner`, `ancla-agent`. **Leerlas del keystore de stellar; nunca imprimir secretos**: para ver solo la dirección pública usar `stellar keys address <nombre>`; **prohibido** `stellar keys secret`/`stellar keys show` hacia la salida.
  4. Definir variables de entorno por **nombre de identidad** (no por secreto), p. ej. `ANCLA_ADMIN_IDENTITY=ancla-admin`, y anotar en `.env.example` solo lo público.
  5. Verificar que `.gitignore` excluye `.keys/`, `.env.local`, `.vercel/`.
  6. **Base de datos: no aplica.** Ancla guarda su estado **on-chain** (pins, registro, reglas de la smart account). No agregues base de datos ni servicios de backend de datos sin justificación y sin aprobación de Esteban.
- **Comandos:**
  ```bash
  stellar --version                       # 30.0.1
  stellar keys generate ancla-admin --network testnet --fund
  stellar keys generate ancla-guardian --network testnet --fund
  stellar keys generate ancla-owner --network testnet --fund
  stellar keys generate ancla-agent --network testnet --fund
  stellar keys ls                         # nombres de identidades
  stellar keys address ancla-admin        # solo la dirección pública
  ```
  (Verifica los flags exactos con `stellar keys generate --help`: en stellar-cli 30.0.1 hay `--fund` y `--config-dir`.)
- **Criterio de aceptación:** las 4 identidades existen en el keystore y están fondeadas en testnet; ninguna salida de terminal, log o archivo del repo contiene un secreto (escaneo `rg -n "S[A-Z2-7]{55}"` = 0 en el repo); herramientas en las versiones fijadas; `.env.example` sin secretos.
- **Entrega:** nota de handoff a Claude Code y a T-08 con las **direcciones públicas** (nunca secretos) y las versiones.
- **Si falla:** si Friendbot no responde, esperar y reintentar (no usar otras fuentes de fondos). Si hay que exponer un secreto para "verificar", **no lo hagas**: reporta.
- **Prompt (Cursor):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Cursor (dueño del montaje/infra). Tarea T-26 (AGENTS.md §5): en la compu de Esteban verifica/instala Rust stable + wasm32v1-none, stellar-cli 30.0.1 y Node 24. Genera las llaves de testnet ancla-admin, ancla-guardian, ancla-owner y ancla-agent con `stellar keys generate <nombre> --network testnet --fund` (Friendbot). Léelas del keystore de stellar y NUNCA imprimas secretos (nada de `stellar keys secret`/`show` en la salida). Crea .env.example solo con valores públicos y nombres de identidades. No agregues base de datos: Ancla no la necesita (estado on-chain). Entrega nota de handoff con direcciones públicas y versiones.
  ```

---

### T-08 — Despliegue limpio e idempotente en testnet
- **Responsable:** **Cursor** (dueño de la infra: ejecuta el script, despliega y hace el redeploy limpio). **Claude Code** *escribe* el script `scripts/deploy-testnet.mjs` y se lo entrega a Cursor.
- **Depende de:** T-03, T-05 (verifier), T-07 (helpers) y **T-26** (entorno, llaves testnet y variables, de Cursor). **Cuándo:** 11-dic.
- **Archivos:** `scripts/deploy-testnet.mjs`, `deployments/testnet.json`, `evidence/txlog.jsonl`.
- **Pasos:**
  1. Compilar los wasm necesarios: Ancla (3 crates + verifier WebAuthn), verifier ed25519 de OZ (`multisig_ed25519_verifier_example`, opcional), y de Mainspring `mainspring_spring`, `tipjar_v1`, `tipjar_v2` (en el clon de Mainspring: `cargo build --target wasm32v1-none --release -p mainspring-spring -p tipjar-v1 -p tipjar-v2`, con `SOROBAN_SDK_BUILD_SYSTEM_SUPPORTS_SPEC_SHAKING_V2=1`).
  2. **Cursor:** usar las llaves de testnet creadas en **T-26** (admin, guardian, owner/dueño, agent) en el keystore de stellar, fondeadas **solo con Friendbot**. No generar llaves nuevas en esta tarea ni imprimir secretos.
  3. **Claude Code escribe / Cursor ejecuta.** Orden de despliegue (como `js/setup.mjs` del probe): subir wasm → Spring(admin, guardian) → registro(admin) → verifiers → política → cuenta (`__constructor(name, signers=[passkey o ed25519 del dueño], policies=map vacío, registry)`) → `create_tag("tipjar", hash_A, delay=0)` → dos jars por **referencia externa** `(spring, "tipjar")` (`createCustomContract` con `externalRef`).
  4. Añadir la regla del agente: `CallContract(jar1)` + signer del agente + política `code_pin` con `{target: jar1, pinned: A, registry}` + `valid_until`.
  5. Guardar direcciones y hashes en `deployments/testnet.json`. El script debe ser **idempotente** (si ya existe, no lo repite) y aceptar `--fresh`.
- **Comandos:**
  ```bash
  node scripts/deploy-testnet.mjs --fresh
  node scripts/deploy-testnet.mjs        # segunda corrida: no debe redeployar
  ```
- **Criterio de aceptación:** desde cero, `--fresh` termina sin error; segunda corrida no crea nada nuevo; `deployments/testnet.json` completo; todas las txs en `txlog.jsonl`; el agente puede retirar una vez con código A (como el chequeo 3b del día 1).
- **Entrega:** Cursor entrega a ChatGPT o Claude chat (T-09, validación independiente) los enlaces de stellar.expert, `evidence/EVIDENCIA.md`, + `deployments/testnet.json` (sin llaves) + `evidence/txlog.jsonl`.
- **Si falla:** ver §6.5 (trampas conocidas); no cambies el criterio. Si el fallo es del **script**, Cursor lo reporta a Claude Code con el error (sin secretos) y Claude Code lo corrige; si es del **entorno** (keystore, friendbot, versiones), lo resuelve Cursor.
- **Prompts:**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  (Para Claude Code — escribir el script) Eres Claude Code. Tarea T-08 (AGENTS.md §5): escribe scripts/deploy-testnet.mjs, un despliegue idempotente en testnet desde cero (Spring de Mainspring, registro, verifiers, política, cuenta Ancla con firmante passkey, tag "tipjar"→A, dos jars por referencia externa, regla del agente con code_pin y valid_until) basado en js/setup.mjs del paquete semilla. El script debe leer las llaves del keystore de stellar por nombre de identidad (variable ANCLA_*_IDENTITY), sin imprimir secretos, y guardar direcciones en deployments/testnet.json y txs en evidence/txlog.jsonl. Tú NO lo ejecutas en testnet: lo ejecuta Cursor. Entrega el script con instrucciones de uso.
  ```
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  (Para Cursor — ejecutar y desplegar) Eres Cursor. Tarea T-08 (AGENTS.md §5): con el entorno y las llaves testnet de T-26 (keystore de stellar; nunca imprimas secretos), ejecuta scripts/deploy-testnet.mjs --fresh que escribió Claude Code, verifica que la segunda corrida no redeploya, que deployments/testnet.json queda completo y que el agente puede retirar una vez con código A. Si el script falla por código, repórtalo a Claude Code; si falla por entorno, arréglalo tú. Entrega deployments/testnet.json, txlog.jsonl y los enlaces de stellar.expert a ChatGPT o Claude chat (T-09).
  ```

---

### T-09 — Validación independiente del redeploy limpio
- **Responsable:** **ChatGPT** (alternativa: **Claude chat**), revisando los **enlaces de stellar.expert/tx que Cursor reporte**. El redeploy lo hace Cursor. **Depende de:** T-08. **Cuándo:** 11-dic, noche.
- **Por qué así (lo más práctico):** ChatGPT/Claude chat no necesitan terminal ni llaves; los enlaces de testnet son públicos y cualquiera puede comprobar estado, operaciones y eventos. **Complemento opcional:** Cursor corre `node scripts/diag.mjs <hash>` (lee los eventos de diagnóstico por RPC) y pega la salida, porque el código de error de un contrato (`contractCode`) a veces no se ve en la vista resumida de stellar.expert.
- **Qué debe entregar Cursor al revisor:** (1) `deployments/testnet.json` (direcciones y hashes, sin llaves); (2) tabla `evidence/EVIDENCIA.md` con una fila por paso: paso, esperado, resultado, **enlace completo** `https://stellar.expert/explorer/testnet/tx/<hash>`, código leído en diagnóstico; (3) salida de `diag.mjs` de cada fallo esperado.
- **Pasos del revisor:**
  1. Abrir cada enlace y confirmar: red = testnet, estado (éxito o fallo) y que coincide con lo que dice la fila.
  2. Flujo mínimo del día 1: retiro con A OK → `propose`+`execute` A→B → **misma autorización** falla con **#3** → repin → OK.
  3. Comprobar que los fallos "esperados" tienen el código correcto y no un error de footprint (ver §6.4). Si no hay código leído, marcar "no confirmado".
  4. Comparar costos con PLAN §8.2 y anotar diferencias.
  5. Señalar cualquier fila sin enlace, sin código o contradictoria.
- **Criterio de aceptación:** informe con tabla paso → esperado → real → enlace → veredicto (respaldado / parcial / no confirmado); la independencia viene de que el revisor **no** ejecutó nada.
- **Entrega:** informe a Esteban, a Cursor y a Claude Code (si hay hallazgos).
- **Prompt (ChatGPT o Claude chat):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres el revisor independiente. Tarea T-09 (AGENTS.md §5): te adjunto la tabla evidence/EVIDENCIA.md y deployments/testnet.json que reportó Cursor, con enlaces de stellar.expert/tx, y la salida de scripts/diag.mjs de los fallos esperados. Abre cada enlace y verifica: que es testnet, el estado de la tx y que coincide con la fila. Confirma el flujo mínimo del día 1 (retiro con A OK, A→B, la misma autorización falla con #3, repin, OK) y que ningún fallo "esperado" sea en realidad un error de footprint. Entrega una tabla paso→esperado→real→enlace→veredicto. No inventes datos ni aceptes una fila sin enlace.
  ```

---

### T-10 — Registro v1: gobernanza asimétrica
- **Responsable:** Claude Code. **Depende de:** T-04. **Cuándo:** 12-dic.
- **Archivos:** `contracts/revocation-registry/src/lib.rs`, `src/test.rs`.
- **Pasos (🟡 diseño de PLAN §4.8; ver D-4):**
  1. Mantener compatibilidad: `is_revoked(hash) -> bool` sigue existiendo y es lo que consulta la cuenta.
  2. Estado: `Members` (N, fijos en el constructor), `Threshold` (M), `Revoked(hash)` (permanente, append-only), `Suspended(hash) → hasta_ledger`, `RevokedBy(publisher, hash)`, propuestas de revocación `Proposal(hash) → aprobaciones`.
  3. Funciones: `suspend(member, hash, until_ledger)` (1 de N; duración máxima fija); `propose_revoke(member, hash)` y `approve_revoke(member, hash)` (al llegar a M ⇒ `Revoked`); `self_revoke(publisher, hash)` (con `publisher.require_auth()`, efecto **solo** para ese publicador); `is_revoked(hash)` = permanente **o** suspensión vigente; `is_revoked_by(publisher, hash)`.
  4. Eventos indexables: `suspended`, `revoked`, `self_revoked`.
  5. Errores nuevos **201+**; documentarlos en PLAN §4.5.
  6. Persistencia: todo en `persistent` con `extend_ttl`; **nada** en `temporary`.
  7. Tests (PLAN §3.4 punto 6): incluir que `self_revoke` de A no afecta el hash de B, que la suspensión expira, que M-1 aprobaciones no revocan, que un no-miembro falla.
- **Criterio de aceptación:** todos los tests pasan; las funciones y eventos existen; `is_revoked(hash)` conserva la firma anterior; errores 201+ documentados.
- **Entrega:** nota de handoff con la API final y los eventos (para T-11, T-12 y la UI).
- **Si falla:** si el diseño de §4.8 resulta inviable, proponer una alternativa mínima (suspensión 1-de-N + revocación M-de-N, sin autorrevocación) y **avisar a Esteban**.
- **Prompt (Claude Code):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude Code. Tarea T-10 (AGENTS.md §5): implementa el registro de revocación v1 con gobernanza asimétrica según docs/PLAN.md §4.8 (autorrevocación por publicador acotada a su propio hash, suspensión 1-de-N con vencimiento, revocación permanente M-de-N, eventos indexables). Conserva is_revoked(hash). Todo en storage persistent con extend_ttl. Escribe los tests adversariales indicados y documenta los códigos de error nuevos (201+).
  ```

---

### T-11 — Cuenta y política consumen la gobernanza
- **Responsable:** Claude Code. **Depende de:** T-03, T-10. **Cuándo:** 12-dic.
- **Archivos:** `contracts/ancla-account/src/lib.rs`, `contracts/code-pin-policy/src/lib.rs` + tests.
- **Pasos:**
  1. Permitir un `trusted_publisher: Option<Address>` por pin (cuenta y política) y que el chequeo sea `is_revoked(hash) || is_revoked_by(publisher, hash)` cuando exista.
  2. No cambiar los códigos 1–8 ni 101–112: se reutilizan `Revoked`/`AcctRevoked`/`GuardRevoked`/`RcvRevoked`.
  3. Tests por cada superficie (política, pin de cuenta, guard, receptor).
  4. Medir el costo extra del chequeo adicional.
- **Criterio de aceptación:** tests verdes; el costo extra medido y anotado; `scripts/` y PLAN actualizados.
- **Entrega:** nota de handoff; a ChatGPT (T-12).
- **Prompt (Claude Code):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude Code. Tarea T-11 (AGENTS.md §5): integra el registro v1 en ancla-account y code-pin-policy con un trusted_publisher opcional por pin (is_revoked(hash) OR is_revoked_by(publisher, hash)) sin cambiar los códigos de error existentes. Añade tests y mide el costo extra.
  ```

---

### T-12 — Revisión adversarial de la gobernanza (diseño y código)
- **Responsable:** **ChatGPT**. **Depende de:** T-10, T-11. **Cuándo:** 12-dic, noche.
- **Cómo:** revisión **de escritorio** del código del registro v1 y de su uso en `ancla-account`/`code-pin-policy` (Esteban adjunta los archivos o el enlace al repo privado si ChatGPT tiene acceso), más la salida de los tests de Claude Code. ChatGPT **no ejecuta** nada; si propone un ataque concreto, Claude Code lo convierte en un test local (testutils) y Cursor lo corre en testnet si hace falta.
- **Pasos:** intentar romper (en el papel/código): (1) autorrevocar el hash de otro publicador (griefing); (2) revocar con M−1 aprobaciones; (3) suspensión en el ledger de vencimiento (borde ±1); (4) expiración del TTL del registro y de los pins (¿qué pasa si no se extiende?); (5) un miembro suspende repetidamente; (6) reentrada o llamadas desde `__check_auth`; (7) costo y tamaño con muchos hashes.
- **Criterio de aceptación:** informe con cada ataque: intento, resultado esperado según el código (citando archivo y línea), veredicto y severidad (propia, sin inventar métricas); lista de tests que Claude Code debe agregar.
- **Entrega:** `docs/internal/handoff/<fecha>-T-12.md` a Esteban y a Claude Code.
- **Prompt (ChatGPT):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres ChatGPT, revisor adversarial. Tarea T-12 (AGENTS.md §5): te adjunto el código del registro de revocación v1 y de ancla-account/code-pin-policy, y la salida de los tests. Revisa el diseño de gobernanza (PLAN §4.8) y busca cómo romperlo: griefing por autorrevocación, umbrales M-de-N, bordes de suspensión, TTL/archivado, reentrada. Para cada ataque indica el resultado esperado citando archivo y línea, un veredicto y una severidad, y qué test local debería agregar Claude Code. No inventes comportamiento: si no está en el código, dilo.
  ```

---

### T-13 — UI de la demo
- **Responsable:** Cursor. **Depende de:** T-06, T-08, T-14 (servidor local del agente), T-26 (entorno/variables). **Cuándo:** 13-dic.
- **Archivos:** `app/src/**`.
- **Pasos:**
  1. Leer direcciones de `deployments/testnet.json`. **La UI no contiene llaves privadas de agente/dueño**; las acciones del agente y de Mainspring las ejecuta un servidor local (`scripts/agent-server.mjs`, T-14) en `127.0.0.1`. La UI solo firma con el **passkey** del usuario.
  2. Pantallas: (1) **Cuenta**: crear/conectar passkey; (2) **Permisos**: reglas, hash fijado vs hash resuelto hoy (vista `resolved_hash`), estado `OK / CAMBIÓ / REVOCADO / SUSPENDIDO`; (3) **Acto 1/2** con botones: *Agente retira*, *Mainspring: cambiar tag A→B*, *Reintentar con la misma autorización* (muestra #3), *Re-fijar con passkey*, *Revocar B* (muestra #4), *Intentar regla alterna* (muestra #102 con pin de cuenta); (4) **Acto 3 TW**: crear escrow oficial, fondear/aprobar, `pin_receiver`, cambiar el código del receptor, liberar (muestra #107/#109), re-fijar, liberar OK.
  3. Cada acción muestra: hash de tx con enlace a stellar.expert, estado, **código de error decodificado** (leído de eventos de diagnóstico vía servidor), costo.
  4. Textos en inglés con opción ES; mostrar siempre la etiqueta "testnet".
- **Criterio de aceptación:** los actos 1–3 se recorren de principio a fin desde la UI en testnet con passkey real; sin llaves en el navegador salvo el passkey; capturas/grabación de pantalla guardadas.
- **Entrega:** a Esteban (ensayo) y a ChatGPT o Claude chat (T-17).
- **Si falla:** si un paso no se puede en UI, dejar el comando CLI equivalente visible en pantalla y avisar.
- **Prompt (Cursor):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Cursor. Tarea T-13 (AGENTS.md §5): construye la UI de la demo en app/ con las 4 pantallas de la tarea (cuenta con passkey, permisos con hash fijado vs hash resuelto, actos 1 y 2, acto 3 de Trustless Work). La UI no guarda llaves de agente ni de dueño: las acciones del agente y de Mainspring las ejecuta un servidor local en 127.0.0.1 (T-14). Muestra el código de error decodificado y el enlace a stellar.expert de cada tx. Usa deployments/testnet.json.
  ```

---

### T-14 — Scripts de los actos 1 y 2 y servidor local del agente
- **Responsable:** Claude Code **escribe** los scripts y el servidor; **Cursor los ejecuta** en testnet y hace los despliegues/redeploys necesarios. **Depende de:** T-08, T-11. **Cuándo:** 13-dic.
- **Archivos:** `scripts/act1-mainspring.mjs`, `scripts/act2-revocation.mjs`, `scripts/agent-server.mjs`, `scripts/diag.mjs`.
- **Pasos:**
  1. **Acto 1:** retiro con A (OK) → firmar la autorización previa (guardarla) → Mainspring `propose`+`execute` A→B → **reenviar la misma autorización**: debe fallar con #3 → intento nuevo: falla en simulación (`Error(Auth, InvalidAction)`) → re-fijar con el signer del dueño → retiro OK. Mostrar que no hubo evento de sistema `executable_update` (leer eventos de la tx de `execute`).
  2. **Acto 2:** `revoke(B)` → retiro falla con #4 → regla alterna "agent-any" → bypass funciona **sin** pin de cuenta → `set_account_pin(jar1, B)` → el mismo intento falla con #102. 🟡 Opcional: suspensión y autorrevocación (T-10).
  3. Helper de **falla forzada**: reenviar la tx con el `SorobanTransactionData` de la simulación previa **unido** a las entradas de solo lectura que la autenticación necesita (registro, instancia/tag del destino, código); luego `diag.mjs <hash>` lee `contractCode` de los eventos de diagnóstico. Ver §6.4. Solo valida como evidencia si el código coincide con el esperado.
  4. `agent-server.mjs`: servidor HTTP local en `127.0.0.1` con endpoints por acción (agent-withdraw, flip-tag, revoke, bypass…), que lee las llaves del **keystore de stellar** por nombre de identidad (T-26) y devuelve `{hash, status, errorCode, feeCharged}`. **No** expone llaves ni escucha fuera de loopback.
  5. Cada acción añade su línea a `evidence/txlog.jsonl` y una fila a `evidence/EVIDENCIA.md`.
- **Comandos:** `node scripts/act1-mainspring.mjs && node scripts/act2-revocation.mjs`
- **Criterio de aceptación:** ambos scripts corren de principio a fin sobre un despliegue limpio y terminan con una tabla "paso → resultado → código → hash" donde los códigos son 3, 4 y 102; sin secretos en la salida.
- **Entrega:** scripts + servidor a Cursor (que los ejecuta y los integra en la UI, T-13); evidencia de las corridas de Cursor (enlaces de stellar.expert) a ChatGPT o Claude chat (T-17).
- **Si falla:** si una falla forzada devuelve un código distinto, **no lo cuentes**: arregla el footprint (§6.4/6.5) o repórtalo.
- **Prompt (Claude Code):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude Code. Tarea T-14 (AGENTS.md §5): escribe act1-mainspring.mjs y act2-revocation.mjs (flujos del día 1: A→B con misma autorización bloqueada #3, repin, revocación #4, bypass por regla alterna y cierre con pin de cuenta #102), el helper de falla forzada con lectura del código en eventos de diagnóstico, y un servidor HTTP local solo en 127.0.0.1 que ejecute las acciones del agente y de Mainspring para la UI, leyendo las llaves del keystore de stellar por nombre de identidad. Tú escribes los scripts; Cursor los ejecuta en testnet. Nunca imprimas secretos. Una falla solo cuenta si el código leído coincide con el esperado.
  ```

---

### T-15 — Script del acto 3 (Trustless Work, receptor fijado)
- **Responsable:** Claude Code **escribe** el script (reserva: Command Code); **Cursor lo ejecuta** en testnet. **Depende de:** T-11, T-14. **Cuándo:** 13-dic.
- **Archivos:** `scripts/act3-trustless-work.mjs`, `scripts/lib/tw.mjs`.
- **Pasos:** portar `tw10.mjs` (preparación), `tw14.mjs` y `tw16.mjs` (flujos) a un solo script. Pasos del flujo (los de PLAN §8.4, escrow E6): crear escrow con la **fábrica oficial** → fondear y aprobar desde la cuenta Ancla → release sin pin (#107) → `pin_receiver` → Mainspring cambia el código del receptor → release bloqueado (#109) → re-fijar → release OK; verificar saldos antes/después (receptor +neto, escrow en 0).
  - La **dirección de la fábrica** y el **hash oficial** deben leerse del storage de la fábrica (`DataKey::ApprovedWasmHash`, persistent), no copiarse de documentos. Valores de testnet del 10-dic: fábrica single `CD4UZWN7MRMW7B6C74F6ES4YMKTZGGN6UBRSDCA5QKNQSRZYS6EPTZEQ`, hash `20acea48…9c3` (ver PLAN §6.1). **Reconfirmar antes de usar** (TW puede redeployar).
- **Criterio de aceptación:** corre dos veces seguidas con escrows nuevos y produce los códigos 107 y 109 leídos en diagnóstico, y el release final exitoso; saldos coherentes con la fee de 0,3 %.
- **Entrega:** script a Cursor (lo ejecuta; T-13 acto 3); filas de evidencia de las corridas de Cursor (enlaces de stellar.expert) a ChatGPT o Claude chat (T-17).
- **Si falla:** ver §6.6 (detalles de TW). Si TW cambió la fábrica, avisar a Esteban.
- **Prompt (Claude Code):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude Code. Tarea T-15 (AGENTS.md §5): une tw10/tw14/tw16 del paquete semilla en scripts/act3-trustless-work.mjs: escrow con la fábrica oficial de Trustless Work (lee el hash aprobado del storage de la fábrica), cuenta Ancla como approver y release_signer, receptor = instancia Mainspring, release sin pin (#107), pin_receiver, cambio de código del receptor, release bloqueado (#109), re-fijar y release OK. Confirma los códigos en eventos de diagnóstico y verifica saldos. Detalles de TW en AGENTS.md §6.6.
  ```

---

### T-16 — CORTE del 14-dic: ensayo completo y congelación
- **Responsable:** Esteban + **Cursor** (hace el redeploy limpio del ensayo y corre los scripts/UI) + Claude Code (arregla bloqueadores de código). **Depende de:** T-13, T-14, T-15, T-12. **Cuándo:** lunes 14-dic, hasta el mediodía.
- **Pasos:** (1) redeploy limpio (`--fresh`) **por Cursor**; (2) recorrer los 3 actos **desde la UI con el passkey de Esteban**; (3) registrar en `EVIDENCIA.md`; (4) corregir solo bloqueadores; (5) etiquetar `v0.1-freeze`; (6) a partir de aquí **no se agregan funciones**, solo arreglos.
- **Criterio de aceptación:** el flujo completo de PLAN §12 corre en testnet: *permiso vigente → cambio A→B → misma regla bloqueada → re-fijar → hash revocado bloqueado → bypass cerrado → TW receptor fijado*.
- **Si falla:** aplicar **PLAN §12** (criterio de abandono) y avisar a Esteban **de inmediato**; la decisión de abandonar es suya.
- **Prompt:** a cada IA, el de su tarea; Esteban decide el go/no-go con el informe de T-17.

---

### T-17 — Validación independiente y go/no-go (corte del 14-dic)
- **Responsable:** **ChatGPT** (alternativa: **Claude chat**), revisando los enlaces de stellar.expert/tx que reporte Cursor. El redeploy lo hace Cursor. **Depende de:** T-16. **Cuándo:** 14-dic, tarde.
- **Pasos:** con `evidence/EVIDENCIA.md` y los enlaces del redeploy limpio y de los 3 actos (Cursor los reporta; opcional: salida de `scripts/diag.mjs`), verificar cada tx (estado y código de error), revisar la lista de criterios de aceptación T-03…T-15, comparar números con lo medido, listar discrepancias y riesgos abiertos, y dar una recomendación explícita **GO / NO-GO** frente a PLAN §12 (sin probabilidades).
- **Criterio de aceptación:** informe con cada acto en verde/rojo, enlaces completos y recomendación.
- **Prompt (ChatGPT o Claude chat):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres el revisor independiente. Tarea T-17 (AGENTS.md §5): te adjunto evidence/EVIDENCIA.md con los enlaces de stellar.expert/tx del redeploy limpio y de los 3 actos que ejecutó Cursor, y las salidas de diag.mjs. Verifica cada tx por su enlace, revisa los criterios de aceptación T-03…T-15 y entrega GO/NO-GO frente a PLAN §12 con enlaces completos y la lista de discrepancias. No des probabilidades de ganar ni inventes resultados.
  ```

---

### T-18 — README (inglés y español)
- **Responsable:** Claude (chat). **Depende de:** T-16/T-17. **Cuándo:** 15-dic.
- **Archivos:** `README.md` (EN), `README.es.md` (ES), `docs/LIMITES.md`.
- **Contenido obligatorio:** problema (con la nota honesta: concepto de CAP-68, debate #1969); qué hace Ancla; demo con enlaces a txs (de `EVIDENCIA.md`); arquitectura (componentes, `__check_auth`, por qué a nivel de cuenta: bypass demostrado); herramientas de Stellar usadas (OZ smart accounts con passkey, Trustless Work, CAP-85 con Mainspring) **sin afirmar** qué cuenta como bonus; cómo correr (comandos reales y probados por Grok Bot en T-24); tests; **límites** (PLAN §11.1) y trabajo relacionado (PLAN §3) con tono respetuoso hacia Mainspring y TW; licencia. Solo hechos de `PLAN.md` y `EVIDENCIA.md`.
- **Criterio de aceptación:** cada afirmación del README tiene una fila en `EVIDENCIA.md` o un archivo del repo que la respalde; los comandos del README coinciden con los scripts reales; sin nombres de personas ni de ZEEK/Dev3pack (D-1).
- **Prompt (Claude):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude (chat). Tarea T-18 (AGENTS.md §5): redacta el README en inglés (y la versión en español) del proyecto Ancla v2 usando SOLO los hechos de docs/PLAN.md y de evidence/EVIDENCIA.md que te adjunto. Incluye problema, qué hace, demo con enlaces a txs, arquitectura, herramientas de Stellar usadas, cómo correrlo, tests, límites honestos y trabajo relacionado (Mainspring, TW, CAP-68). No inventes resultados, no cites la rúbrica no oficial como oficial, no afirmes qué cuenta como bonus. No incluyas nombres de personas ni organizaciones. Marca [NO VERIFICADO] lo que lo sea.
  ```

---

### T-19 — Deck y guion del video
- **Responsable:** Claude (chat) (apoyo opcional: Claude Design para el diseño visual). **Depende de:** T-16. **Cuándo:** 15-dic.
- **Archivos:** `docs/PITCH.md` (deck ≤ 10 diapositivas con notas), `docs/DEMO.md` (guion cronometrado de 3–4 min; la duración máxima exigida **no está verificada**: confirmar en la página de entrega).
- **Estructura 🟡 del deck:** 1 Problema (CAP-85, firma sin hash) · 2 Por qué importa (permisos de larga vida, agentes) · 3 Qué ya existe y qué no (Mainspring, etc.: lado operador vs lado cuenta) · 4 Solución (cuenta confía en (dirección, código)) · 5 Arquitectura · 6 Demo acto 1–2 · 7 Demo acto 3 TW · 8 Límites honestos · 9 Herramientas de Stellar usadas · 10 Qué sigue. Guion en PLAN §10.2 como base.
- **Criterio de aceptación:** cada diapositiva con una cifra o afirmación tiene su fila de evidencia; sin cifras inventadas (no inventar impacto en LatAm); el guion cabe en el tiempo.
- **Prompt (Claude):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Claude (chat). Tarea T-19 (AGENTS.md §5): prepara el deck (máx. 10 diapositivas, con notas) y el guion cronometrado del video (3–4 min) de Ancla v2 usando SOLO docs/PLAN.md y evidence/EVIDENCIA.md. Sigue el guion de PLAN §10.2. Sin cifras ni citas inventadas. Incluye una diapositiva de límites honestos y una de trabajo relacionado.
  ```

---

### T-20 — Verificación de afirmaciones del README, deck y guion (claim-check)
- **Responsable:** **ChatGPT**. **Depende de:** T-18, T-19. **Cuándo:** 15-dic, noche.
- **Pasos:** extraer cada afirmación factual del README, del deck y del guion; asociarla a una fila de `EVIDENCIA.md`, a un archivo del repo o a una fuente pública; verificar fuentes citadas (sin contactar a nadie); marcar **respaldada / parcial / sin respaldo / falsa**; proponer redacciones corregidas.
- **Criterio de aceptación:** tabla afirmación → evidencia → veredicto; **cero** afirmaciones "sin respaldo" en la versión final.
- **Prompt (ChatGPT):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres ChatGPT. Tarea T-20 (AGENTS.md §5): audita cada afirmación del README, el deck y el guion contra EVIDENCIA.md (con enlaces de stellar.expert), el repo y fuentes públicas directas que te adjunto. Entrega una tabla afirmación→evidencia→veredicto y redacciones corregidas. No aceptes afirmaciones a ciegas ni copies citas sin abrir la fuente.
  ```

---

### T-21 — Revisión crítica tipo jurado (red team)
- **Responsable:** ChatGPT. **Depende de:** T-18, T-19. **Cuándo:** 16-dic.
- **Pasos:** Esteban adjunta `PLAN.md`, README, deck y guion. ChatGPT actúa como jurado de SDF, OZ, Trustless Work y Stellar Chile/Rise In por separado; lista objeciones ordenadas por riesgo; revisa PLAN §10.3 y propone mejoras de respuesta; señala sobreafirmaciones. **No** reescribe contratos ni cambia alcance.
- **Criterio de aceptación:** lista priorizada con acción sugerida y dueño; Esteban decide cuáles aplicar.
- **Prompt (ChatGPT):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Actúa como un jurado exigente de la hackathon Build Your Bridge (Stellar/Soroban) con cuatro perfiles: SDF, OpenZeppelin, Trustless Work y Stellar Chile/Rise In. Lee el PLAN, el README, el deck y el guion adjuntos. Dame: (1) las 15 objeciones más duras ordenadas por riesgo; (2) para cada una, la mejor respuesta honesta con la evidencia disponible; (3) cualquier afirmación inflada o sin respaldo; (4) qué cambiarías en la narrativa. No inventes hechos del proyecto; si falta evidencia, dilo.
  ```

---

### T-22 — Video v1
- **Responsable:** Esteban. **Depende de:** T-16, T-19. **Cuándo:** 16-dic.
- **Pasos:** grabar pantalla + voz siguiendo `docs/DEMO.md`, sobre un **redeploy limpio** que hace **Cursor** (para tener txs vigentes); grabar además un **respaldo** del recorrido completo por CLI por si la UI falla en la demo en vivo; guardar el video fuera del repo hasta T-25.
- **Criterio de aceptación:** video v1 con los 3 actos y los códigos de error visibles; duración dentro del límite que exija la entrega [NO VERIFICADO: confirmar el límite].

---

### T-23 — Correcciones y pulido (buffer)
- **Responsable:** Claude Code (contratos/scripts), Cursor (UI e infra: redeploys, variables de entorno), Claude (textos). **Depende de:** T-20, T-21, T-22. **Cuándo:** 17–18-dic.
- **Pasos:** aplicar solo cambios aprobados por Esteban; mantener CI verde; actualizar `docs/LIMITES.md`; **sin funciones nuevas**. Si un arreglo toca contratos, reimplementar tests y repetir T-17 parcialmente.
- **Criterio de aceptación:** `cargo test --workspace` y build de la app verdes; README y deck actualizados; `docs/internal/handoff/` al día.

---

### T-24 — Auditoría final (secretos, privacidad, enlaces, comandos)
- **Responsable:** **Cursor** (escaneo con **gitleaks** o similar, en la compu de Esteban) + **checklist manual de Esteban**. **Depende de:** T-23. **Cuándo:** 18-dic.
- **Pasos (Cursor):**
  0. Construir el **snapshot de publicación**: exportar el árbol del repo **sin historial** (`git archive` o copia) **excluyendo** `AGENTS.md`, `docs/internal/`, `.keys/` y todo documento con nombres de personas/organizaciones (revisar también `evidence/txlog.jsonl`); auditar **ese snapshot**.
  1. Escanear secretos en el snapshot **y en el historial**: `gitleaks detect --source . --log-opts="--all"` (o `gitleaks git .`; verifica la sintaxis de tu versión con `gitleaks --help`) y `rg -n "S[A-Z2-7]{55}" .`; revisar `.gitignore`.
  2. Buscar menciones que vinculen a Esteban/ZEEK/Dev3pack en archivos, historial de commits, `package.json`, licencias y metadatos.
  3. Verificar por RPC que **todos** los hashes de tx citados existen y tienen el estado indicado (y listarlos con enlace completo para que ChatGPT los revise si Esteban quiere una segunda opinión).
  4. Clonar limpio y correr los comandos del README tal cual.
- **Checklist manual (Esteban):** abrir el snapshot y confirmar: sin llaves, sin nombres/correos personales, sin `AGENTS.md`/`docs/internal/`, sin rutas privadas; README con límites honestos; enlaces de demo abren en testnet.
- **Criterio de aceptación:** informe GO/NO-GO de publicación con cero secretos y cero vínculos prohibidos, firmado por la revisión de Cursor y el checklist de Esteban.
- **Prompt (Cursor):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Cursor. Tarea T-24 (AGENTS.md §5): auditoría final antes de publicar. Construye el snapshot de publicación sin historial y sin AGENTS.md ni docs/internal/. Escanea secretos con gitleaks (snapshot e historial) y con rg -n "S[A-Z2-7]{55}"; busca vínculos prohibidos con personas/organizaciones (PLAN §15); verifica por RPC cada hash de tx citado; clona limpio y corre los comandos del README. Entrega GO/NO-GO con evidencia y un checklist manual para que Esteban lo confirme. Si encuentras un secreto, repórtalo SIN imprimirlo.
  ```

---

### T-27 — Proyecto y deploy de la UI en Vercel (infra) — NUEVA
- **Responsable:** **Cursor** (vía Vercel CLI). **Esteban** solo aprueba `vercel login` **una vez**. **Depende de:** T-13 (UI), T-26 (entorno). **Cuándo:** **últimos días** (17–18-dic), después del corte del 14-dic y de la revisión de T-23.
- **Archivos:** `app/` (proyecto Vite), `vercel.json`, `.env.example`, `.vercel/` (ignorado por git).
- **Pasos:**
  1. Instalar la CLI: `npm i -g vercel` (versión actual en npm: 68.9.0 al 10-dic [verificar al instalar]). Pedir a Esteban que apruebe `vercel login` una vez; después Cursor usa la sesión.
  2. Enlazar el proyecto desde `app/`: `vercel link` (proyecto nuevo; nombre genérico, sin nombres de personas u organizaciones, ver D-1).
  3. Configurar variables de entorno **públicas** (`VITE_*`: RPC de testnet, passphrase, direcciones de contratos de `deployments/testnet.json`). **Nunca** subir llaves ni secretos a Vercel; todo `VITE_*` queda visible en el navegador.
  4. **Sin base de datos:** no crear bases de datos, KV ni almacenamiento en Vercel; Ancla no los necesita (estado on-chain).
  5. Deploy de **preview**: `vercel deploy`. Antes de compartir, activar **Deployment Protection** en los previews (recomendación). Deploy de **producción**: `vercel deploy --prod`, solo si Esteban quiere una URL estable.
  6. Probar en la URL: crear passkey, firmar, recorrer los actos. **Ojo:** WebAuthn necesita contexto seguro (HTTPS, que Vercel da) y el `rpId` debe coincidir con el dominio; una passkey creada en `localhost` **no** sirve en el dominio de Vercel, hay que crearla de nuevo ahí.
- **Comandos:**
  ```bash
  cd app
  vercel login          # Esteban lo aprueba una sola vez
  vercel link
  vercel deploy         # preview
  vercel deploy --prod  # producción (opcional)
  ```
- **Criterio de aceptación:** la URL de Vercel carga la UI; los actos se recorren con passkey creado en ese dominio; no hay secretos en variables de entorno ni en el bundle (revisar el bundle con el escaneo de llaves); la nota de handoff registra la URL (interna).
- **Entrega:** URL y nota de handoff a Esteban (para el video, T-22 y checklist de T-24).
- **Exposición:** el deploy deja una **URL pública**. Esteban dijo que no le preocupa tanto la exposición ("es una hacka"), así que **no es un bloqueo**: es una **recomendación** hacerlo en los últimos días o activar Deployment Protection en previews. Si Esteban prefiere mostrarlo antes, adelante.
- **Si falla:** si el login o el proyecto fallan, no intentes otras cuentas ni servicios; reporta a Esteban.
- **Prompt (Cursor):**
  ```
  Contexto: eres una IA colaboradora del proyecto PRIVADO Ancla v2 (hackathon Build Your Bridge de Stellar/Soroban; entrega 20-dic-2026, 8:59 p. m. hora de Costa Rica). Lee completos AGENTS.md y docs/PLAN.md antes de actuar. Reglas duras: nunca imprimas ni pegues llaves privadas; nada público; no contactes a nadie; no inventes resultados, citas ni enlaces (marca [NO VERIFICADO]); horas en hora de Costa Rica; si necesitas una decisión de Esteban, o algo se contradice, o llevas 45 min/3 intentos atascada, detente y avísale (AGENTS.md §1.3).
  Eres Cursor (dueño del montaje/infra). Tarea T-27 (AGENTS.md §5): crea el proyecto de la UI (app/, Vite) en Vercel con la Vercel CLI: vercel link, configurar solo variables públicas VITE_* (RPC de testnet, passphrase, direcciones de deployments/testnet.json), vercel deploy para preview. Esteban aprueba vercel login una sola vez. No agregues base de datos (Ancla no la necesita). Revisa que no haya secretos en variables ni en el bundle. La URL es pública: recomienda desplegar en los últimos días o usar Deployment Protection en previews, pero no es un bloqueo. Ojo con WebAuthn: el rpId debe coincidir con el dominio. Entrega la URL y una nota de handoff.
  ```

---

### T-25 — Entrega (solo Esteban)
- **Responsable:** Esteban. **Depende de:** T-24 en GO. **Cuándo:** sábado 19-dic (reserva: domingo 20-dic; **cierre 8:59 p. m. hora de Costa Rica**, según la captura de Passport; verificar la hora exacta en la página de entrega).
- **Pasos:** (1) decidir D-1: cómo y con qué identidad se hace público el repo; **recomendación 🟡: crear un repo público NUEVO a partir del snapshot de T-24 (historial limpio, sin `AGENTS.md` ni `docs/internal/`)** y dejar el repo de trabajo privado; (2) **publicar** (acción de Esteban, con su aprobación explícita); (3) conectar GitHub en Stellar Passport y enlazar el repo público; (4) subir deck y video; (5) enviar el formulario de la hackathon; (6) guardar capturas de confirmación; (7) **no** contactar a organizadores salvo lo que Esteban decida.
- **Criterio de aceptación:** confirmación de envío guardada; repo público sin llaves.
- **Si falla:** documentar el error; el plan B es enviar con lo que haya antes del cierre; no esperar al último minuto.

---

### Tareas stretch (solo si el 14-dic está en verde; no son compromiso)
- **S-01 — Cobertura de sub-llamadas** (Claude Code; revisión de ChatGPT): investigar si los `require_auth` anidados del destino aparecen en `auth_contexts` y se pueden validar; hoy no está cubierto [NO VERIFICADO]. Entrega: informe y, si es viable, un test.
- **S-02 — Demo en mainnet** (Esteban decide, D-5): implica XLM real; solo con aprobación escrita y un monto máximo definido por Esteban; nada de llaves reales en chats. Mainspring/TW en mainnet: dependencias a verificar [NO VERIFICADO].
- **S-03 — Integración con smart-account-kit / passkey-kit** (Cursor): evaluar si su cliente puede generar la firma para el verifier de OZ (https://github.com/stellar/smart-account-kit; https://github.com/stellar/passkey-kit). Útil para reforzar el bonus de Passkey Kit [NO VERIFICADO si el bonus lo exige].
- **S-04 — Canario de revocación por prueba de exploit:** **no recomendado** (solidez débil, PLAN §3 / verificación §4); solo si sobra tiempo y todo está verde el 16-dic.

---
## 6. Anexo técnico (lo que ya aprendimos; léelo antes de tocar testnet)

### 6.1 Inventario del probe (paquete semilla) y qué reutilizar
Todo está en el paquete semilla (T-01). Rutas originales (en la caja de Grok Bot): `ancla-probe/`.

| Archivo | Qué hace | Reutilizar en |
|---|---|---|
| `js/lib.mjs` | Helpers: `kp(nombre)` (carga llave de testnet; **nunca imprime el secreto**), `invoke(label, source, op, signers, opts)` (simula, firma auth, reenvía, espera, escribe `txlog.jsonl`; con `opts.forceData` reenvía una tx cuya simulación falla), `smartSigner(account, kp, verifier, ruleId)`, `simulateRead`, `call`, constructores de `ScVal` (`sym`, `u32`, `bytes`, `addr`, `str`, `vec`, `map`) y `G(obj, nombre)` para el XDR del SDK 17 | `scripts/lib/` (T-07) |
| `js/twlib.mjs` | Constantes de TW (`TWF`, `OFFICIAL`), `escrowScVal({...})`, `smartSignerN(account, kp, verifier, ruleIds[])`, `i128`, `bool`, `smap` | `scripts/lib/tw.mjs` (T-15) |
| `js/setup.mjs` | Día 1: sube wasm; despliega Spring, registro, verifier, política y cuenta; crea el tag `tipjar` → A (delay 0) | `scripts/deploy-testnet.mjs` (T-08) |
| `js/tests.mjs` | Chequeos 3a–3h del día 1 (retiro, A→B, falla #3, repin, revocación #4, bypass, pin de cuenta #102) | `act1`/`act2` (T-14) |
| `js/diag.mjs`, `diag2.mjs`, `diag3–5.mjs` | Leen los **eventos de diagnóstico** de una tx por hash y extraen `contractCode` | `scripts/diag.mjs` (T-14) |
| `js/events.mjs`, `js/exe.mjs` | Resumen de eventos de una tx; lectura del ejecutable de un contrato por RPC | acto 1 (verificar ausencia de `executable_update`) |
| `js/tw10.mjs` | Setup TW: sube wasm de la cuenta, despliega registro/cuenta, regla del agente, `set_guard`, tag `receptor`, receptor jar y escrow E con la fábrica oficial | `act3` (T-15) |
| `js/tw14.mjs`, `tw16.mjs` | Flujos E5 (revertir B→A) y E6 (A→B): fondear, aprobar, `release` sin pin, `pin_receiver`, cambio de código, release bloqueado, re-fijar, release OK | `act3` (T-15) |
| `js/cfg.mjs`, `js/tw5.mjs` | Lee límites de red (`getLedgerEntries` de config settings) y storage de las fábricas | referencia |
| `ancla_probe.rs` (+ README) | Pruebas locales p1–p6 contra Mainspring (testutils de soroban-sdk 28) | T-04 |

Aviso: algunos scripts del probe (`tw11–tw13`, `tw15`) contienen intentos de "forzado" **inválidos**; no los reutilices. Los válidos son `tw14` y `tw16` (con `setResourceFee`/recursos del forzado ya corregidos en `lib.mjs`).

### 6.2 Cuentas y roles de la demo 🟡
| Rol | Quién | Notas |
|---|---|---|
| `admin` | llave de testnet | despliega, es admin del Spring y del registro v0 |
| `guardian` | llave de testnet | puede hacer `rollback` en Mainspring (un paso) |
| `owner` (dueño de la cuenta Ancla) | **passkey** (final) / ed25519 (probe) | regla 0; autoriza `set_account_pin`, `set_guard`, `repin`, `pin_receiver` (auto-auth de la cuenta) |
| `agent` | llave ed25519 de testnet en `.keys/` | firmante de la regla del agente (`CallContract(jar1)` + `code_pin`) |
| Cuenta Ancla | contrato C | approver y release_signer del escrow de TW |
| Receptor del escrow | instancia Mainspring C (tag `receptor`) | en el probe: contrato jar en referencia externa |

### 6.3 Receta de testnet (sin imprimir secretos)
```bash
# Llaves: las genera Cursor (dueño de la infra) en el keystore de stellar de la compu de Esteban; NUNCA 'stellar keys show'/'secret' hacia la salida
stellar keys generate ancla-admin --network testnet --fund
stellar keys address ancla-admin                      # solo la dirección pública

# Red
#   RPC:        https://soroban-testnet.stellar.org
#   Passphrase: Test SDF Network ; September 2015
# Subir y desplegar (verifica los flags con `stellar contract --help`)
stellar contract upload  --wasm target/wasm32v1-none/release/ancla_account.wasm --source ancla-admin --network testnet
stellar contract invoke  --id <C...> --source ancla-admin --network testnet -- <fn> --arg ...
```
En scripts JS se usa `@stellar/stellar-sdk` 17.5.0 con `rpc.Server` (ver `lib.mjs`). Los despliegues por **referencia externa** (CAP-85) usan `Operation.createCustomContract({ address, externalRef, salt, constructorArgs })`.

### 6.4 Cómo demostrar un bloqueo on-chain (y cómo NO equivocarse)
Hechos del probe:
1. La simulación en modo grabación **no ejecuta `__check_auth`**; una simulación que **falla no devuelve footprint**. Por eso, con la firma real, la simulación falla con `Error(Auth, InvalidAction)` y la tx no se puede enviar tal cual.
2. Para dejar la falla **registrada on-chain**: tomar el `SorobanTransactionData` de la simulación hecha **antes** del cambio (o del flujo exitoso equivalente), **unirle** las entradas de solo lectura que la autenticación necesita (instancia del registro, entrada del tag/instancia del destino y su código), poner un `resourceFee` alto (en el probe: 50 M de stroops en la data y fee 90 M en la tx) y enviarla. La tx entra al ledger con estado FAILED.
3. **Leer el código con `diag`** (eventos de diagnóstico): debe aparecer `contractCode: <esperado>` seguido de "failed account authentication". **Si el error es `trying to access contract instance outside of the footprint` o similar, la falla fue de footprint y NO prueba nada.**
4. Una tx con recursos mal armados puede devolver `tx_soroban_invalid` en el envío (no llega al ledger). En el probe, el forzado válido final usó la data de simulación sin `setResources` extra; si pasa, revisar (a) uniones duplicadas del footprint, (b) fees.
5. Registrar solo los hashes cuyo código leído coincide con el esperado (PLAN §8: #3, #4, #102, #105, #107, #109).

### 6.5 Trampas conocidas (cada una nos costó tiempo)
- `TransactionBuilder` **muta** el número de secuencia de la cuenta: construir con una `Account` nueva por intento.
- Las entradas de auth `addressV2` también hay que firmarlas.
- El SDK JS 17 usa **propiedades** en XDR (no métodos); usa el helper `G(obj, 'nombre')`.
- Un **id de regla por contexto** de auth: el fondeo del escrow de TW tiene 2 contextos (`fund_escrow` + `transfer` interno), así que se firma con `[rid, rid]`; la aprobación y el release usan `[rid]`.
- `__check_auth` **no puede** llamar de vuelta al contrato que está en la pila (el escrow): por eso `pin_receiver` existe y se llama **antes**, fuera de auth.
- TW **bloquea los roles al fondear**; no se puede cambiar el receiver después. Fija el receptor **después** de fondear y antes del release.
- Una prueba de bloqueo que ocurre **después** de `release` consume el escrow: para repetir "sin pin" usa un escrow nuevo o haz la prueba antes de pinear.
- Mainspring no impide downgrades; un `rollback` (guardián, un paso) cambia el hash igual que un upgrade.
- Cambiar un tag **no emite** `executable_update`; no dependas de ese evento.
- Los hashes de las fábricas de TW deben leerse del **storage** de la fábrica, no de documentos (hay un typo en un doc).
- No guardar nada de Ancla en `temporary`.
- El registro v0 usa `extend_ttl` de 3.000.000 ledgers: mantenerlo vivo para la demo y documentar el límite.
- Los errores propios de OZ (`SmartAccountError`) tienen otro rango que 101–112 [NO VERIFICADO el rango]; al leer un código en diagnóstico, confirma a qué contrato pertenece.

### 6.6 Detalles de Trustless Work usados por el acto 3
- **Fábrica oficial single (testnet, 8-dic):** `CD4UZWN7MRMW7B6C74F6ES4YMKTZGGN6UBRSDCA5QKNQSRZYS6EPTZEQ`. Hash aprobado: leer `DataKey::ApprovedWasmHash` (persistent). Valor observado: `20acea4875ad1fa39b538e922f2561b5df7685cafe871958e87693e6d259b9c3`. Fábrica de mainnet single: `CCSUCH5ZPGLS4Q7VQR7LONZWAHUVE54T4FHQR2OJNWQNPY3IX72RJR4B`. Reconfirma antes de usar: TW puede redeployar.
- **Crear:** `tw_new_single_release_escrow(signer, wasm_hash, salt, init_fn, init_args, constructor_args)` con `signer` = admin, `wasm_hash` = el aprobado, `salt` = 32 bytes aleatorios, `init_fn` = `initialize_escrow`, `init_args` = `[Escrow]`, `constructor_args` = `[admin: Address, approved_hash: bytes]`. Cualquier otro hash ⇒ `Error(Contract, #29)`.
- **Forma de `Escrow`** (ver `escrowScVal` en `twlib.mjs`): `amount`, `description`, `dispute{is_disputed, reason, resolved}`, `engagement_id`, `milestones[{approvals{approval_count, approved_by, target}, description, evidence, status}]`, `platform_fee`, `receiver_memo`, `released`, `roles{admin, approvers, dispute_resolvers, observers, platform, receiver, release_signers, service_providers}`, `title`, `trustline{address}`.
- **Roles usados en la prueba:** `admin` = llave admin; `approvers` = [cuenta Ancla]; `service_providers` = [llave owner]; `receiver` = instancia Mainspring (C); `release_signers` = [cuenta Ancla]; `dispute_resolvers` = [llave agent] (debe ser distinto de los demás); `platform` = llave guardian; token = SAC de XLM nativo (`stellar contract id asset --asset native --network testnet`); `amount` = 500.000.000 stroops (50 XLM); un milestone con `target` = 1.
- **Funciones:** `fund_escrow(signer, <get_escrow>, amount)`, `approve_milestones(indices, signer)`, `release_funds(release_signer, trustless_work_address)` (paga 0,3 % a `trustless_work_address` y el neto al receiver), `get_escrow()`. En el probe, `trustless_work_address` fue una llave G de prueba; la dirección de fee oficial por red **debe confirmarse con la documentación de TW** [NO VERIFICADO].
- **Reglas de validación:** el admin debe ser distinto de los demás roles; el dispute resolver debe diferir de approvers, providers, releasers, receiver y platform; milestone `target` ≤ número de approvers.
- **Ruta CCTP:** `release_funds` solo reenvía cross-chain si el receiver registró un destino; en la demo no se usa.
- **Evidencia de referencia:** PLAN §8.3 y §8.4.

---

## 7. Qué hacer según el problema (tabla rápida)

| Síntoma | Causa probable | Acción |
|---|---|---|
| `Error(Auth, InvalidAction)` en simulación con la firma real | La política/cuenta bloqueó (comportamiento esperado) **o** firma/regla equivocada | Confirma con la simulación previa al cambio; si es un bloqueo esperado, usa el forzado (§6.4); si no, revisa ids de regla por contexto |
| `trying to access contract instance outside of the footprint` | Footprint incompleto en el forzado | Unir entradas faltantes (§6.4); **no cuenta como evidencia** |
| `tx_soroban_invalid` al enviar | Recursos/fee o footprint mal formados | Revisa §6.4 punto 4 |
| `Error(Contract, #29)` en la fábrica de TW | Hash distinto del aprobado | Usa el hash del storage de la fábrica |
| `EscrowPropertiesMismatch` | Cambiar roles tras fondear | Crea otro escrow; fija receptor tras fondear |
| `__check_auth` re-entrante | Llamar al escrow desde `__check_auth` | Pinea con `pin_receiver` antes (fuera de auth) |
| friendbot no responde | Límites/caída | Esperar y reintentar; no usar otras fuentes de fondos |
| Una prueba que antes pasaba ahora falla | Cambio en contratos/versiones/red | No lo maquilles; reporta (§1.3) y pide una revisión independiente a ChatGPT o Claude chat |
| Duda de si algo es "oficial" (rúbrica, bonus, hora) | La rúbrica y la lista del bonus no están publicadas/legibles | Marca [NO VERIFICADO]; que Esteban lo confirme en la página oficial |

---

## 8. Plantillas

### 8.1 Nota de handoff (`docs/internal/handoff/AAAA-MM-DD-T-xx.md`)
```markdown
# Handoff T-xx — <título>
- Fecha y hora (CR): 
- Responsable (IA):
- Rama/commit:
## Qué hice
## Cómo reproducirlo (comandos exactos)
## Archivos tocados
## Resultados de pruebas (pegar salida resumida; SIN secretos)
## Evidencia (hashes de tx con enlace completo; código de error leído en diagnóstico)
## Qué falta / riesgos abiertos
## Decisiones tomadas o pendientes (D-x)
## Qué necesita la siguiente IA
```

### 8.2 Fila de `evidence/EVIDENCIA.md`
```markdown
| 2026-12-11 3:42 p. m. CR | Acto 1 / paso 4 | Misma autorización tras A→B | Falla #3 CodeChanged | Falla #3 (diag) | [`<hash>`](https://stellar.expert/explorer/testnet/tx/<hash completo>) | Claude Code |
```
Estados permitidos: `Pasa`, `Falla esperada (código leído)`, `Falla esperada (código NO confirmado)`, `Falla inesperada`, `Medición local`.

### 8.3 Entrada de `docs/internal/DECISIONES.md`
```markdown
## D-x — <tema> (AAAA-MM-DD h:mm a. m./p. m. CR)
- Decisión: 
- Quién decidió: Esteban / default de PLAN §14
- Motivo:
- Impacto en tareas:
```

### 8.4 Reporte de bloqueo (`docs/internal/BLOCKERS.md`)
```markdown
## <T-xx> — <síntoma corto> (fecha y hora CR)
- Qué intentaba:
- Comando exacto (sin secretos):
- Qué esperaba / qué pasó:
- Lo que ya descarté:
- Propuesta y qué necesito de Esteban:
```

---

## 9. Checklist final de entrega (T-24/T-25)
- [ ] Repo: `cargo test --workspace` verde; app compila; CI verde; versiones fijadas.
- [ ] `deployments/testnet.json` vigente; todos los hashes de tx citados existen (RPC).
- [ ] `evidence/EVIDENCIA.md` completo; ninguna fila de "falla esperada" sin código leído **en lo que se muestra como evidencia**.
- [ ] README (EN/ES) con límites honestos, trabajo relacionado y comandos probados en una clonación limpia.
- [ ] Deck (≤ 10 diapositivas) y video (con respaldo grabado).
- [ ] Escaneo de secretos del repo e historial: **0**.
- [ ] Vercel (T-27, si se usa): URL de preview/producción probada con passkey; sin secretos en variables `VITE_*` ni en el bundle; Deployment Protection en previews si Esteban lo quiere (recomendación, no bloqueo).
- [ ] Sin base de datos agregada (Ancla no la necesita: estado on-chain), salvo justificación aprobada por Esteban.
- [ ] Sin vínculos con Esteban/ZEEK/Dev3pack hasta la decisión D-1; sin datos personales.
- [ ] Passport: GitHub conectado y repo público enlazado (Esteban).
- [ ] Hora exacta de cierre verificada en la página de entrega (hoy: 20-dic 8:59 p. m. hora de CR según la captura; no verificada).
- [ ] Capturas de confirmación de envío guardadas.

## 10. Historial de este documento
- 10-dic-2026, 4:29 p. m. (hora de Costa Rica): Cursor, T-06. Cliente passkey en `app/` (Vite + TypeScript). Los tests comparan digest, sig_data y key_data con el vector de T-05. La ceremonia real en el navegador de Esteban queda pendiente.
- 10-dic-2026, 3:45 p. m. (hora de Costa Rica): Cursor, T-26. Rust stable 1.100.1 con `wasm32v1-none`, stellar-cli 30.0.1 y Node 24.24.0 en este entorno. Cuatro identidades nuevas de testnet, fondeadas con Friendbot. La red reportó protocolo 30.
- 10-dic-2026, 3:24 p. m. (hora de Costa Rica): Esteban eligió MIT para el código de Ancla (D-7). El aviso de copyright usa la identidad Psybre. Mainspring en `reference/poc/` sigue en Apache-2.0.
- 10-dic-2026, 3:22 p. m. (hora de Costa Rica): Esteban confirmó que está inscrito en Build Your Bridge y que tiene perfil de Stellar Passport (D-2).
- 10-dic-2026, 3:18 p. m. (hora de Costa Rica): Esteban decidió que https://github.com/Psybre/Ancla.git se queda público. La regla de repo privado queda reemplazada para ese repo. Sigue prohibido vincular a Esteban, ZEEK o Dev3pack.
- 10-dic-2026, 3:10 p. m. (hora de Costa Rica): Cursor, T-02. Se agregó la regla 1.1.9 (ninguna IA como autora o coautora; el zip del semilla no la traía). Estructura de §3.1 creada. El semilla queda en `reference/poc/` porque Esteban pidió versionarlo ahí.
- 10-dic-2026, 3:00 p. m. (hora de Costa Rica): confirmación de Esteban: todo lo de llaves, secretos, identidades de stellar, fondeo y variables de entorno es de Cursor (llaves nuevas; las de las pruebas anteriores no se reutilizan ni se transfieren). Se verificó que el repo https://github.com/Psybre/Ancla.git es **público** y ya contiene `AGENTS.md` y `PLAN.md`. No se hizo push de la versión actualizada (sin acceso de escritura desde esta máquina; además sobrescribiría los archivos existentes).
- 10-dic-2026, 2:58 p. m. (hora de Costa Rica): pasada final. Esteban ya no usa a Grok Bot en el flujo (solo a demanda). T-01 queda hecho (paquete semilla `ancla-seed.zip`; Esteban lo copia al repo `Psybre/Ancla`). Validación independiente (T-09, T-17) → ChatGPT o Claude chat revisando enlaces de stellar.expert que reporta Cursor. Revisión adversarial de gobernanza (T-12) y verificación de afirmaciones (T-20) → ChatGPT. Auditoría final de secretos/privacidad (T-24) → Cursor (gitleaks) + checklist manual de Esteban.
- 10-dic-2026, 1:51 p. m. (hora de Costa Rica): ajuste de roles decidido por Esteban: Cursor dueño de todo el montaje/infra (repo local, llaves testnet, deploys y redeploy limpio, scripts de setup, variables de entorno, Vercel) además de la UI/passkey; Claude Code enfocado en contratos, tests y scripts de los actos; Grok Bot solo validación independiente (T-09 y T-17 ya no hacen redeploy). Tareas nuevas: T-02b (workspace Rust, antes parte de T-02), T-26 (entorno/llaves) y T-27 (Vercel). Nota: sin base de datos.
- 10-dic-2026, 1:02 p. m. (hora de Costa Rica): primera versión, escrita por Grok Bot a pedido de Esteban con base en las pruebas de testnet del 10-dic. Los siguientes cambios deben registrarse aquí con fecha, hora de CR y autor (IA o persona).
