import { fleet, health, runAction, type FleetState, type Views } from './api';
import { ACCOUNT_STEPS, ACT1, ACT2, ACT3, type StepDef } from './acts';
import type { CopyKey } from './copy';
import { formatXlm } from './format';
import { applyStatic, fmt, getLang, locale, onLang, setLang, t } from './i18n';
import { classify, explainError, explainPasskeyError, stateLabel, type StepRun } from './outcome';
import { createPasskey, rpId, type CreatedPasskey } from './passkey';
import { codeChip } from './ui/chip';
import { createCompare, type CompareKind, type CompareModel, type CompareStatus } from './ui/compare';
import { byId, h, icon, type Child } from './ui/dom';
import { contractUrl, hashValue, txUrl } from './ui/hash';
import { announce } from './ui/live';
import { createTimeline, describeRun } from './ui/timeline';
import { EVIDENCE_CODES, EVIDENCE_TX_COUNT } from './evidence';
import { renderEvidence } from './ui/evidence';
import { createHero } from './ui/hero';
import { initCountUp, initReveal, initScrollUi, initSpotlight } from './ui/motion';
import { createSimulator } from './ui/simulator';
import { toast, type ToastTone } from './ui/toast';
import { copyButton } from './ui/hash';
import type { StepState } from './outcome';

type Tab = 'account' | 'act1' | 'act2' | 'act3';
const TABS: Tab[] = ['account', 'act1', 'act2', 'act3'];

const state = {
  server: 'checking' as 'checking' | 'up' | 'down',
  fleet: undefined as FleetState | undefined,
  views: undefined as Views | undefined,
  loaded: false,
  refreshing: false,
  updatedAt: undefined as Date | undefined,
  passkey: null as CreatedPasskey | null,
  busy: false,
  tab: 'account' as Tab,
};
const runs = new Map<string, StepRun>();
const PENDING: StepRun = { state: 'pending' };

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

// ---- step details ---------------------------------------------------------------------------------

function details(def: StepDef, run: StepRun): HTMLElement | null {
  const r = run.result;
  const rows: Array<[CopyKey, Child]> = [];
  if (def.id === 'acct-passkey' && run.state === 'done' && state.passkey) {
    rows.push(['pubkey', hashValue(hex(state.passkey.publicKey), { head: 6, tail: 6 })]);
    rows.push(['cred', hashValue(hex(state.passkey.credentialId), { head: 6, tail: 6 })]);
  }
  if (r?.hash) rows.push(['tx', hashValue(r.hash, { href: r.link ?? txUrl(r.hash) })]);
  const chip = run.state === 'done' ? null : codeChip(r?.errorCode);
  if (chip) rows.push(['code', chip]);
  if (r?.feeCharged != null && r.feeCharged !== '') rows.push(['fee', `${formatXlm(r.feeCharged, locale())} XLM`]);
  if (typeof r?.executableUpdateEmitted === 'boolean') rows.push(['evtLabel', t(r.executableUpdateEmitted ? 'evtYes' : 'evtNo')]);
  if (r?.escrow) rows.push(['escrow', hashValue(r.escrow, { href: r.escrowLink ?? contractUrl(r.escrow) })]);
  if (r?.receiverDelta) rows.push(['received', `${formatXlm(r.receiverDelta, locale())} XLM`]);
  if (r?.signerId != null) rows.push(['signerId', fmt('signerInRule', { id: r.signerId, rule: r.ruleId ?? 0 })]);
  if (r?.warning) rows.push(['warning', /revoked/i.test(r.warning) ? t('warnRevokedPin') : r.warning]);
  if (r?.note && run.state !== 'done') rows.push(['serverNote', h('span', { class: 'raw' }, r.note)]);
  if (run.error?.raw) rows.push(['rawError', h('code', { class: 'raw mono' }, run.error.raw)]);

  const help = run.error ? h('p', { class: 'help', 'data-tone': 'error' }, t(run.error.key)) : null;
  const list = rows.length
    ? h('dl', { class: 'facts' }, ...rows.map(([key, value]) => h('div', { class: 'fact' }, h('dt', {}, t(key)), h('dd', {}, value))))
    : null;
  if (!help && !list) return null;
  return h('div', { class: 'step-details' }, help, list);
}

// ---- comparison -------------------------------------------------------------------------------------

const compare = createCompare(() => void loadState());

function compareModel(kind: CompareKind): CompareModel {
  const base = { kind, registry: state.views?.revoked, updatedAt: state.updatedAt };
  if (!state.loaded) return { ...base, status: 'loading' };
  const views = state.views;
  if (!views) return { ...base, status: 'unavailable' };
  if (kind === 'rule') {
    const map: Record<string, CompareStatus> = { OK: 'ok', CHANGED: 'changed', REVOKED: 'revoked', NONE: 'none' };
    return { ...base, status: map[(views.ruleStatus ?? '').toUpperCase()] ?? 'unavailable', pinned: views.rulePinned, resolved: views.resolved };
  }
  if (!('receiver' in views)) return { ...base, status: 'unavailable' }; // server older than this UI
  const rcv = views.receiver;
  if (!rcv) return { ...base, status: 'empty' };
  if (rcv.error) return { ...base, status: 'unavailable', escrow: rcv.escrow };
  const map: Record<string, CompareStatus> = { OK: 'ok', CHANGED: 'changed', REVOKED: 'revoked', NOPIN: 'nopin', NONE: 'none' };
  return { ...base, status: map[rcv.status ?? ''] ?? 'unavailable', pinned: rcv.pinned, resolved: rcv.resolved, escrow: rcv.escrow };
}

function renderCompare() {
  if (state.tab === 'account') return;
  compare.update(compareModel(state.tab === 'act3' ? 'receiver' : 'rule'));
}

// ---- timelines --------------------------------------------------------------------------------------

const hooks = {
  run: (def: StepDef) => void runStep(def),
  getRun: (def: StepDef) => runs.get(def.id) ?? PENDING,
  // Server steps wait for the local server; the browser passkey step does not need it.
  disabled: (def: StepDef) => state.busy || (def.id === 'acct-signer' && !state.passkey) || (!!def.action && state.server === 'down'),
  details,
};
const STEPS: Record<Tab, StepDef[]> = { account: ACCOUNT_STEPS, act1: ACT1, act2: ACT2, act3: ACT3 };
const timelines = [
  [ACCOUNT_STEPS, 'steps-account'],
  [ACT1, 'steps-act1'],
  [ACT2, 'steps-act2'],
  [ACT3, 'steps-act3'],
].map(([defs, slot]) => {
  const timeline = createTimeline(defs as StepDef[], hooks);
  byId(slot as string).append(timeline.el);
  return timeline;
});

/** WebAuthn refuses an IP address as rpId: the passkey needs a domain such as localhost. */
const onIpHost = () => /^(\d{1,3}\.){3}\d{1,3}$|^\[/.test(location.hostname);
const localhostUrl = () => `${location.protocol}//localhost${location.port ? `:${location.port}` : ''}${location.pathname}`;

async function createBrowserPasskey(): Promise<StepRun> {
  if (!window.isSecureContext) return { state: 'error', error: { key: 'errInsecure' } };
  if (onIpHost()) return { state: 'error', error: { key: 'errIpHost', raw: fmt('openAt', { url: localhostUrl() }) } };
  if (!window.PublicKeyCredential) return { state: 'error', error: { key: 'errNoWebAuthn' } };
  try {
    state.passkey = await createPasskey();
    return { state: 'done', result: { outcome: 'passkey-created' } };
  } catch (error) {
    state.passkey = null;
    return { state: 'error', error: { key: explainPasskeyError(error), raw: error instanceof Error ? error.message : undefined } };
  }
}

async function serverAlive(): Promise<boolean> {
  try {
    await health();
    return true;
  } catch {
    return false;
  }
}

async function runStep(def: StepDef) {
  if (state.busy) return;
  state.busy = true;
  runs.set(def.id, { state: 'running' });
  render();
  announce(describeRun(def, { state: 'running' }));

  let run: StepRun;
  try {
    if (!def.action) {
      run = await createBrowserPasskey();
    } else {
      const body = def.id === 'acct-signer' && state.passkey
        ? { publicKey: hex(state.passkey.publicKey), credentialId: hex(state.passkey.credentialId) }
        : (def.body ?? {});
      const result = await runAction(def.action, body);
      state.server = 'up';
      run = { state: classify(result, def.expect), result };
      if (run.state === 'error') {
        const raw = result.error ?? (result.status ? `status ${result.status}` : undefined);
        run.error = { key: explainError(raw ?? ''), raw };
      }
      if (result.views) {
        state.views = result.views;
        state.updatedAt = new Date();
        state.loaded = true;
      }
      if (result.escrow && state.fleet) state.fleet.tw = { ...state.fleet.tw, escrow: result.escrow };
    }
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    const alive = await serverAlive();
    if (!alive) state.server = 'down';
    run = { state: 'error', error: { key: alive ? explainError(raw) : 'errServer', raw } };
  }
  state.busy = false;
  runs.set(def.id, run);
  render();
  announce(describeRun(def, run));
  notify(def, run);
}

// ---- feedback ---------------------------------------------------------------------------------------

const FINISHED: StepState[] = ['done', 'signed', 'expected'];
const TOAST_TONE: Partial<Record<StepState, ToastTone>> = {
  done: 'ok', signed: 'ok', expected: 'bad', unconfirmed: 'warn', simulated: 'warn', unexpected: 'warn', error: 'error',
};
const TAB_NUM: Record<Tab, CopyKey> = { account: 'tabAccountNum', act1: 'tabAct1Num', act2: 'tabAct2Num', act3: 'tabAct3Num' };

function notify(def: StepDef, run: StepRun) {
  const tone = TOAST_TONE[run.state];
  if (!tone) return;
  const chip = run.state === 'expected' || run.state === 'unexpected' ? codeChip(run.result?.errorCode) : null;
  toast(tone, t(stateLabel(run)), chip ?? t(def.title));
}

function renderProgress() {
  for (const tab of TABS) {
    const defs = STEPS[tab];
    const done = defs.filter((def) => FINISHED.includes((runs.get(def.id) ?? PENDING).state)).length;
    const complete = done === defs.length;
    const count = document.querySelector<HTMLElement>(`[data-count-for="${tab}"]`);
    if (count) {
      count.textContent = fmt('conProgress', { done, total: defs.length });
      count.toggleAttribute('data-complete', complete);
    }
    const banner = document.querySelector<HTMLElement>(`[data-done-for="${tab}"]`);
    if (banner) {
      banner.replaceChildren(icon('check'), h('span', {}, fmt('actDone', { act: t(TAB_NUM[tab]) })));
      banner.hidden = !complete;
    }
  }
}

// ---- account card -----------------------------------------------------------------------------------

function renderAccount() {
  const f = state.fleet;
  const rows: Array<[CopyKey, Child]> = [
    ['accountAddress', f?.account ? hashValue(f.account, { href: contractUrl(f.account), head: 5, tail: 5 }) : '—'],
    ['network', t('testnet')],
    ['agentRule', f?.agentRule != null ? fmt('ruleN', { n: f.agentRule }) : '—'],
    ['bypassRuleLabel', f?.bypassRule != null ? fmt('ruleN', { n: f.bypassRule }) : t('noneYet')],
    ['rpIdLabel', !window.isSecureContext
      ? t('errInsecure')
      : onIpHost()
        ? h('span', {}, h('code', { class: 'mono' }, rpId()), ' · ', t('errIpHost'), ' ', h('a', { href: localhostUrl() }, localhostUrl()))
        : h('code', { class: 'mono' }, rpId())],
  ];
  byId('account-card').replaceChildren(
    h('dl', { class: 'facts facts-card' }, ...rows.map(([key, value]) => h('div', { class: 'fact' }, h('dt', {}, t(key)), h('dd', {}, value)))),
  );
}

// ---- server status ------------------------------------------------------------------------------------

function renderServer() {
  const indicator = byId('server');
  indicator.dataset.state = state.server;
  byId('server-text').textContent = t(state.server === 'up' ? 'serverUp' : state.server === 'down' ? 'serverDown' : 'serverChecking');
  byId('server-alert').hidden = state.server !== 'down';
}

// ---- tabs ----------------------------------------------------------------------------------------------

function select(tab: Tab, focus = false) {
  state.tab = tab;
  for (const button of document.querySelectorAll<HTMLButtonElement>('[role="tab"]')) {
    const on = button.dataset.tab === tab;
    button.setAttribute('aria-selected', String(on));
    button.tabIndex = on ? 0 : -1;
    if (on && focus) button.focus();
  }
  for (const panel of document.querySelectorAll<HTMLElement>('[role="tabpanel"]')) {
    const on = panel.dataset.panel === tab;
    panel.hidden = !on;
    if (on) {
      panel.classList.remove('enter');
      void panel.offsetWidth;
      panel.classList.add('enter');
      panel.querySelector('.cmp-slot')?.append(compare.el);
    }
  }
  renderCompare();
}

function bindTabs() {
  const list = byId('tablist');
  const buttons = [...list.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  for (const button of buttons) button.addEventListener('click', () => select(button.dataset.tab as Tab));
  list.addEventListener('keydown', (event) => {
    const index = TABS.indexOf(state.tab);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(TABS[(next + TABS.length) % TABS.length], true);
  });
}

// ---- language ----------------------------------------------------------------------------------------

function renderLang() {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-lang]')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === getLang()));
  }
}

// ---- load and render -----------------------------------------------------------------------------------

async function loadState() {
  if (state.refreshing) return;
  state.refreshing = true;
  try {
    await health();
    const next = await fleet();
    state.fleet = next;
    state.views = next.views;
    state.updatedAt = new Date();
    state.server = 'up';
  } catch {
    state.server = 'down';
  } finally {
    state.loaded = true;
    state.refreshing = false;
    render();
  }
}

const hero = createHero();
byId('hero-visual').append(hero.el);
const simulator = createSimulator();
byId('simulator').append(simulator.el);

function renderLegend() {
  byId('codes-legend').replaceChildren(...[3, 4, 102, 107, 109, 110].map((code) => codeChip(code) as HTMLElement));
}

function render() {
  applyStatic();
  renderLang();
  renderServer();
  renderAccount();
  renderCompare();
  for (const timeline of timelines) timeline.update();
  renderProgress();
}

/** Language change: also the landing parts, which are built once. */
function renderAll() {
  render();
  hero.render();
  simulator.render();
  renderEvidence(byId('evidence-cards'));
  renderLegend();
}

function boot() {
  bindTabs();
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-lang]')) {
    button.addEventListener('click', () => setLang(button.dataset.lang === 'es' ? 'es' : 'en'));
  }
  byId('retry').addEventListener('click', () => {
    state.server = 'checking';
    renderServer();
    void loadState();
  });
  onLang(renderAll);
  byId('cmd-copy').replaceWith(copyButton('node scripts/agent-server.mjs'));
  byId('stat-codes').dataset.count = String(EVIDENCE_CODES.length);
  byId('stat-txs').dataset.count = String(EVIDENCE_TX_COUNT);
  const fromHash = location.hash.slice(1) as Tab;
  const deepLink = TABS.includes(fromHash);
  select(deepLink ? fromHash : 'account');
  renderAll();
  if (deepLink) byId('console').scrollIntoView();
  initReveal();
  initCountUp();
  initSpotlight();
  initScrollUi();
  void loadState();
}

boot();
