# Decisiones

Registro de D-x. Plantilla: AGENTS.md §8.3.

## D-1 — Repo de trabajo e identidad de commits (2026-12-10 3:08 p. m. CR)
- Decisión: El repo de trabajo es https://github.com/Psybre/Ancla.git. Los commits salen como `Psybre <142825992+Psybre@users.noreply.github.com>`, sin coautor y sin trailer de IA. La visibilidad del repo ya es **pública** (verificada el 10-dic-2026). No se cambió en T-02. El default de PLAN §14 (repo privado hasta el 19-dic y un snapshot público nuevo en T-25) sigue pendiente de una orden explícita para cambiar la visibilidad.
- Quién decidió: Esteban, en el chat del 10-dic (identidad Psybre y seguir sobre este repo). La visibilidad no se decidió de nuevo.
- Motivo: Esteban pidió esa identidad y arrancar T-02 sobre el repo que ya existe.
- Impacto en tareas: T-02 y las que siguen commitean con esa identidad. Hacer el repo privado, o publicar un snapshot limpio, queda para cuando Esteban lo pida (T-25).

## D-2 — Inscripción en la hackathon y Passport (2026-12-10 3:08 p. m. CR)
- Decisión: [NO VERIFICADO]. No hay confirmación en este chat de que el registro de Build Your Bridge ni el perfil de Stellar Passport existan.
- Quién decidió: pendiente de Esteban. El default de PLAN §14 era que Esteban lo confirmara hoy.
- Motivo: Esteban pidió hacer lo previo y empezar T-02 sin contestar D-2.
- Impacto en tareas: T-02 no se bloqueó por esa instrucción. Si no está inscrito, hay que parar antes de la entrega (T-25) y replantear.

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

## D-7 — Licencia (2026-12-10 3:08 p. m. CR)
- Decisión: MIT o Apache-2.0, sin elegir una de las dos. T-02 no crea `LICENSE`.
- Quién decidió: default de PLAN §14, que deja las dos opciones. Falta que Esteban elija una.
- Motivo: el default no fija un solo archivo de licencia.
- Impacto en tareas: el archivo `LICENSE` espera esa elección. No bloquea T-02b.

## D-8 — Quién toca llaves (2026-12-10 3:08 p. m. CR)
- Decisión: solo Cursor. Llaves nuevas de testnet, fondeo solo con Friendbot, leídas del keystore de stellar. Las llaves de las pruebas anteriores no se reutilizan ni se transfieren. T-02 no las genera.
- Quién decidió: Esteban, 10-dic-2026, 3:00 p. m. CR (ya escrito en AGENTS.md §1.1 y §3.7). Coincide con el default de PLAN §14.
- Motivo: las demás IAs no tienen tareas que toquen secretos.
- Impacto en tareas: T-26 genera las cuatro identidades. T-08 y los actos los ejecuta Cursor.
