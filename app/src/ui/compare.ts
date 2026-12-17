// "Pinned vs running today": the core of the demo. Built once, updated in place, so the state change can animate.
import type { HashRef } from '../api';
import type { CopyKey } from '../copy';
import { diffMask, groups } from '../format';
import { fmt, locale, t } from '../i18n';
import { codeChip } from './chip';
import { h, icon, setIcon, type IconName } from './dom';
import { contractUrl, copyButton, hashValue } from './hash';

export type CompareKind = 'rule' | 'receiver';
export type CompareStatus = 'loading' | 'unavailable' | 'empty' | 'none' | 'ok' | 'changed' | 'revoked' | 'nopin';

export type CompareModel = {
  kind: CompareKind;
  status: CompareStatus;
  pinned?: HashRef;
  resolved?: HashRef;
  registry?: { A?: boolean; B?: boolean };
  escrow?: string | null;
  updatedAt?: Date;
};

const LOOK: Record<CompareStatus, { tone: string; icon: IconName; label: CopyKey; op: string }> = {
  loading: { tone: 'neutral', icon: 'dot', label: 'stLoading', op: '' },
  unavailable: { tone: 'neutral', icon: 'alert', label: 'stUnavailable', op: '' },
  empty: { tone: 'neutral', icon: 'minus', label: 'stEmpty', op: '' },
  none: { tone: 'neutral', icon: 'minus', label: 'stNone', op: '' },
  ok: { tone: 'ok', icon: 'check', label: 'stOk', op: '=' },
  changed: { tone: 'bad', icon: 'x', label: 'stChanged', op: '≠' },
  revoked: { tone: 'bad', icon: 'ban', label: 'stRevoked', op: '=' },
  nopin: { tone: 'bad', icon: 'minus', label: 'stNoPin', op: '' },
};

/** Verdict line and the code Ancla answers with, per subject and status. */
const VERDICT: Record<CompareKind, Partial<Record<CompareStatus, [CopyKey, number?]>>> = {
  rule: {
    ok: ['vRuleOk'],
    changed: ['vRuleChanged', 3],
    revoked: ['vRuleRevoked', 4],
    none: ['vNone'],
    loading: ['vLoading'],
    unavailable: ['vUnavailable'],
  },
  receiver: {
    ok: ['vRcvOk'],
    changed: ['vRcvChanged', 109],
    revoked: ['vRcvRevoked', 110],
    nopin: ['vRcvNoPin', 107],
    empty: ['vRcvEmpty'],
    none: ['vNone'],
    loading: ['vLoading'],
    unavailable: ['vUnavailable'],
  },
};

function versionText(ref?: HashRef): string {
  if (!ref?.hash) return t('cmpNoValue');
  if (ref.label === 'A' || ref.label === 'B') return fmt('cmpVersion', { v: ref.label });
  return t('cmpOther');
}

/** The full hash in 8 groups of 8; characters that differ from `against` are marked. */
function hashBody(value: string, against?: string | null): HTMLElement {
  const mask = against ? diffMask(value, against) : [];
  let index = 0;
  const visual = h('span', { class: 'hash-groups', 'aria-hidden': 'true' });
  for (const group of groups(value)) {
    const span = h('span', { class: 'hash-group' });
    let run = '';
    let runDiff = false;
    const flush = () => {
      if (!run) return;
      span.append(runDiff ? h('mark', { class: 'diff' }, run) : document.createTextNode(run));
      run = '';
    };
    for (const char of group) {
      const differs = mask[index] ?? false;
      if (differs !== runDiff) {
        flush();
        runDiff = differs;
      }
      run += char;
      index += 1;
    }
    flush();
    visual.append(span);
  }
  return h('code', { class: 'hash-full mono', 'aria-label': fmt('fullValue', { value }) }, visual);
}

export function createCompare(onRefresh: () => void) {
  const statusIcon = icon('dot', 'icon icon-status');
  const statusText = h('span', { class: 'cmp-status-text' });
  const status = h('p', { class: 'cmp-status' }, statusIcon, statusText);
  const eyebrow = h('p', { class: 'eyebrow' });
  const title = h('h3', { class: 'cmp-title', id: 'cmp-title' });

  const pinnedCap = h('figcaption', { class: 'hcard-cap' });
  const pinnedBody = h('div', { class: 'hcard-body' });
  const resolvedCap = h('figcaption', { class: 'hcard-cap' });
  const resolvedBody = h('div', { class: 'hcard-body' });
  const op = h('div', { class: 'cmp-op', 'aria-hidden': 'true' });

  const verdict = h('p', { class: 'cmp-verdict' });
  const registry = h('p', { class: 'cmp-registry' });
  const updated = h('span', { class: 'cmp-updated' });
  const refreshLabel = h('span', {});
  const refresh = h('button', { type: 'button', class: 'btn btn-quiet btn-sm' }, icon('refresh'), refreshLabel);
  refresh.addEventListener('click', onRefresh);
  const scope = h('p', { class: 'cmp-scope' });

  const el = h('section', { class: 'compare', 'aria-labelledby': 'cmp-title', 'data-status': 'loading' },
    h('header', { class: 'cmp-head' }, h('div', {}, eyebrow, title), status),
    h('div', { class: 'cmp-grid' },
      h('figure', { class: 'hcard' }, pinnedCap, pinnedBody),
      op,
      h('figure', { class: 'hcard hcard-today' }, resolvedCap, resolvedBody)),
    verdict,
    h('div', { class: 'cmp-meta' }, registry, h('div', { class: 'cmp-meta-right' }, updated, refresh)),
    scope);

  let previous: CompareStatus | undefined;

  function fillCard(cap: HTMLElement, body: HTMLElement, label: CopyKey, ref: HashRef | undefined, loading: boolean, against?: string | null) {
    cap.replaceChildren(h('span', { class: 'hcard-label' }, t(label)), h('span', { class: 'ver' }, loading ? '' : versionText(ref)));
    if (loading) {
      body.replaceChildren(h('span', { class: 'skeleton', 'aria-hidden': 'true' }), h('span', { class: 'skeleton short', 'aria-hidden': 'true' }));
      return;
    }
    const hash = ref?.hash;
    if (!hash) {
      body.replaceChildren(h('p', { class: 'hcard-empty' }, '—'));
      return;
    }
    body.replaceChildren(hashBody(hash, against), h('div', { class: 'hcard-foot' }, copyButton(hash)));
  }

  function update(model: CompareModel) {
    const look = LOOK[model.status];
    const loading = model.status === 'loading';
    el.dataset.status = model.status;
    el.dataset.tone = look.tone;
    if (previous !== undefined && previous !== model.status) {
      el.classList.remove('is-shifting');
      void el.offsetWidth; // restart the transition
      el.classList.add('is-shifting');
    }
    previous = model.status;

    eyebrow.textContent = t(model.kind === 'rule' ? 'cmpRuleEyebrow' : 'cmpRcvEyebrow');
    title.textContent = t('cmpTitle');
    setIcon(statusIcon, look.icon);
    statusText.textContent = t(look.label);
    op.textContent = look.op;

    const differs = model.status === 'changed' ? model.pinned?.hash : undefined;
    fillCard(pinnedCap, pinnedBody, 'cmpPinned', model.pinned, loading);
    fillCard(resolvedCap, resolvedBody, 'cmpResolved', model.resolved, loading, differs);

    const [verdictKey, code] = VERDICT[model.kind][model.status] ?? ['vUnavailable'];
    verdict.replaceChildren(t(verdictKey), ...(code ? [' ', codeChip(code) as HTMLElement] : []));

    const reg = model.registry;
    const item = (name: string, revoked?: boolean) =>
      h('span', { class: 'reg-item', 'data-revoked': revoked ? 'true' : 'false' },
        h('span', { class: 'mono' }, name), ' ', revoked ? t('regRevoked') : t('regActive'));
    registry.replaceChildren(
      h('span', { class: 'meta-label' }, t('registry')),
      ...(reg ? [item('A', reg.A), item('B', reg.B)] : [h('span', { class: 'reg-item' }, '—')]),
    );
    if (model.kind === 'receiver' && model.escrow) {
      registry.append(h('br', {}), h('span', { class: 'meta-label' }, t('escrow')), ' ', hashValue(model.escrow, { href: contractUrl(model.escrow) }));
    }
    updated.textContent = model.updatedAt
      ? fmt('updatedAt', { time: new Intl.DateTimeFormat(locale(), { timeStyle: 'medium' }).format(model.updatedAt) })
      : '';
    refreshLabel.textContent = t('refresh');
    refresh.disabled = loading;
    scope.replaceChildren(t('cmpScope'), ' ', h('a', { href: '#note-scope' }, t('cmpScopeLink')));
  }

  return { el, update };
}
