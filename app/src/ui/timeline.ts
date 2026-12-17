// Numbered steps of an act, with their state. Nodes are built once; update() rewrites text and the result area,
// so the focused button survives every update.
import { ACTOR_LABEL, type StepDef } from '../acts';
import { fmt, t } from '../i18n';
import { stateLabel, stateNote, toneOf, type StepRun, type StepState } from '../outcome';
import { codeChip } from './chip';
import { append, h, icon, setIcon, type IconName } from './dom';

export type TimelineHooks = {
  run: (def: StepDef) => void;
  getRun: (def: StepDef) => StepRun;
  disabled: (def: StepDef) => boolean;
  /** Facts shown under the state: tx link, code, fee… */
  details: (def: StepDef, run: StepRun) => HTMLElement | null;
};

const MARK: Record<StepState, IconName | null> = {
  pending: null,
  running: null,
  done: 'check',
  signed: 'pen',
  expected: 'ban',
  unconfirmed: 'question',
  simulated: 'question',
  unexpected: 'alert',
  error: 'alert',
};

export function createTimeline(defs: StepDef[], hooks: TimelineHooks) {
  const list = h('ol', { class: 'steps' });
  const items = defs.map((def, index) => {
    const number = String(index + 1).padStart(2, '0');
    const glyph = icon('check', 'icon icon-mark');
    const marker = h('div', { class: 'step-marker', 'aria-hidden': 'true' }, h('span', { class: 'step-num' }, number), glyph);
    const actor = h('p', { class: 'step-actor' });
    const title = h('h3', { class: 'step-title', id: `${def.id}-title` });
    const hint = h('p', { class: 'step-hint' });
    const expect = h('p', { class: 'step-expect' });
    const button = h('button', { type: 'button', class: 'btn btn-step', 'aria-describedby': `${def.id}-title` });
    button.addEventListener('click', () => hooks.run(def));
    const progress = h('div', { class: 'progress', hidden: true }, h('span', { class: 'progress-bar' }));
    const result = h('div', { class: 'step-result' });
    const li = h('li', { class: 'step', style: `--i:${index}` },
      marker,
      h('div', { class: 'step-body' },
        h('div', { class: 'step-head' }, h('div', { class: 'step-text' }, actor, title, hint, expect), button),
        progress,
        result));
    list.append(li);
    return { def, li, glyph, actor, title, hint, expect, button, progress, result };
  });

  function update() {
    // The next step to run is the first one still pending: only its button is primary.
    const next = items.find((item) => hooks.getRun(item.def).state === 'pending');
    for (const item of items) {
      const { def } = item;
      const run = hooks.getRun(def);
      item.li.toggleAttribute('data-next', item === next);
      const tone = toneOf(run.state);
      item.li.dataset.state = run.state;
      item.li.dataset.tone = tone;

      const mark = MARK[run.state];
      if (mark) setIcon(item.glyph, mark);

      item.actor.textContent = t(ACTOR_LABEL[def.actor]);
      item.title.textContent = t(def.title);
      item.hint.textContent = def.hint ? t(def.hint) : '';
      item.hint.hidden = !def.hint;
      item.expect.replaceChildren(
        h('span', { class: 'meta-label' }, t('expectLabel')),
        ' ',
        def.expect === 'pass' ? t('expectPass') : t('expectBlock'),
        ...(def.expect === 'pass' ? [] : [' ', codeChip(def.expect) as HTMLElement]),
      );

      const running = run.state === 'running';
      item.button.textContent = running ? t('running') : run.state === 'pending' ? t('run') : t('runAgain');
      item.button.disabled = hooks.disabled(def);
      item.button.setAttribute('aria-busy', String(running));
      item.progress.hidden = !running;
      item.progress.setAttribute('aria-hidden', 'true');

      if (run.state === 'pending') {
        item.result.replaceChildren();
        continue;
      }
      const note = stateNote(run);
      const label = h('p', { class: 'state', 'data-tone': tone },
        running ? null : icon(mark ?? 'dot'),
        h('span', { class: 'state-text' }, t(stateLabel(run))));
      item.result.replaceChildren();
      append(item.result, [
        label,
        note ? h('p', { class: 'state-note' }, t(note)) : null,
        running ? null : hooks.details(def, run),
      ]);
    }
  }

  return { el: list, update };
}

/** Announcement for the live region. */
export function describeRun(def: StepDef, run: StepRun): string {
  return fmt('announceStep', { step: t(def.title), state: t(stateLabel(run)) });
}
