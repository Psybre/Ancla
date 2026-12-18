// Recorded evidence cards: one per act, each step with its outcome and a stellar.expert link.
import { EVIDENCE, type EvidenceRow } from '../evidence';
import { t } from '../i18n';
import { codeChip } from './chip';
import { h, icon } from './dom';
import { txUrl } from './hash';

function row(r: EvidenceRow, index: number) {
  const tone = typeof r.result === 'number' ? 'bad' : r.result === 'gap' ? 'warn' : 'ok';
  const status = typeof r.result === 'number'
    ? h('span', { class: 'ev-status' }, icon('shield'), t('evBlocked'), ' ', codeChip(r.result) as HTMLElement)
    : h('span', { class: 'ev-status' }, icon(r.result === 'gap' ? 'alert' : 'check'), t(r.result === 'gap' ? 'evGap' : 'evPass'));
  const short = `${r.tx.slice(0, 6)}…${r.tx.slice(-4)}`;
  return h('li', { class: 'ev-row', 'data-tone': tone, style: `--i:${index}` },
    h('span', { class: 'ev-dot', 'aria-hidden': 'true' }),
    h('div', { class: 'ev-main' },
      h('p', { class: 'ev-title' }, t(r.title)),
      r.note ? h('p', { class: 'ev-note' }, t(r.note)) : null,
      h('div', { class: 'ev-meta' },
        status,
        h('a', { class: 'ev-link mono', href: txUrl(r.tx), target: '_blank', rel: 'noopener noreferrer', title: r.tx, 'aria-label': `${t('tx')} ${r.tx} ${t('opensNew')}` },
          short, icon('external', 'icon icon-ext')))));
}

export function renderEvidence(root: HTMLElement): void {
  // Later renders (language change) must not hide cards that were already revealed.
  const again = root.hasAttribute('data-rendered');
  root.setAttribute('data-rendered', '');
  root.replaceChildren(...EVIDENCE.map((act, i) =>
    h('article', { class: `ev-card spot${again ? ' is-in' : ''}`, 'data-reveal': '', style: `--d:${i}` },
      h('header', { class: 'ev-head' },
        h('p', { class: 'eyebrow' }, t(act.num)),
        h('h3', {}, t(act.title)),
        h('p', { class: 'ev-sum' }, t(act.summary))),
      h('ol', { class: 'ev-list' }, ...act.rows.map(row)))));
}
