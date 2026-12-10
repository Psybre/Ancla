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

## D-4 — Gobernanza del registro (2026-12-10 3:08 p. m. CR)
- Decisión: la propuesta de PLAN §4.8.
- Quién decidió: default de PLAN §14, aceptado al pedir que se hiciera lo previo con los defaults.
- Motivo: no hubo otra instrucción.
- Impacto en tareas: T-10.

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
