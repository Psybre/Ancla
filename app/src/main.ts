import { fleet, formatCode, health, isUnconfirmed, runAction, type ActionResult, type FleetState, type Views } from './api';
import { copy, type Copy, type Lang } from './copy';
import { createPasskey, rpId, type CreatedPasskey } from './passkey';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
};

const langKey = 'ancla-lang';
let lang: Lang = localStorage.getItem(langKey) === 'es' ? 'es' : 'en';
let passkey: CreatedPasskey | null = null;
let busy = false;
let lastFleet: FleetState | undefined;

function t(): Copy {
  return copy[lang];
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function applyCopy() {
  const text = t();
  document.documentElement.lang = lang;
  $('title').textContent = text.title;
  $('lede').textContent = text.lede;
  $('lang').textContent = lang === 'en' ? 'ES' : 'EN';
  for (const node of document.querySelectorAll<HTMLElement>('[data-i]')) {
    const key = node.dataset.i as keyof Copy;
    node.textContent = text[key];
  }
  const screens: Array<[string, string]> = [
    ['account', text.accountTitle],
    ['permissions', text.permTitle],
    ['acts', text.actsTitle],
    ['tw', text.twTitle],
  ];
  for (const [id, label] of screens) {
    const tab = document.querySelector<HTMLButtonElement>(`.tab[data-screen="${id}"]`);
    if (tab) tab.textContent = label.replace(/^\d+\.\s*/, '');
  }
  $('rpid').textContent = window.isSecureContext
    ? `${text.rp} ${rpId()}.`
    : text.noWebAuthn;
}

function show(screen: string) {
  for (const panel of document.querySelectorAll<HTMLElement>('[data-panel]')) {
    panel.hidden = panel.dataset.panel !== screen;
  }
  for (const tab of document.querySelectorAll<HTMLButtonElement>('.tab')) {
    tab.classList.toggle('on', tab.dataset.screen === screen);
  }
  if (screen === 'permissions') void loadState();
}

function setBusy(next: boolean) {
  busy = next;
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-action]')) button.disabled = next;
  $<HTMLButtonElement>('add-signer').disabled = next || !passkey;
}

function row(term: string, value: string, href?: string | null) {
  const wrap = document.createElement('div');
  const dt = document.createElement('dt');
  dt.textContent = term;
  const dd = document.createElement('dd');
  if (href) {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.textContent = value;
    dd.append(a);
  } else {
    dd.textContent = value;
  }
  wrap.append(dt, dd);
  return wrap;
}

function showResult(result: ActionResult, isError = false) {
  const text = t();
  const panel = $('result');
  panel.hidden = false;
  const unconfirmed = isUnconfirmed(result.outcome);
  const status = $('result-status');
  status.classList.toggle('error', isError && !unconfirmed);
  status.classList.toggle('pending', unconfirmed);
  status.textContent = unconfirmed ? text.unconfirmed : (result.error ?? result.outcome ?? result.status ?? '');
  const body = $('result-body');
  body.replaceChildren();
  body.append(
    row(text.network, 'testnet'),
    row(text.outcome, unconfirmed ? text.unconfirmed : String(result.outcome ?? '—')),
    row(text.code, formatCode(result.errorCode)),
    row(text.fee, result.feeCharged == null ? '—' : String(result.feeCharged)),
  );
  if (result.hash && result.link) body.append(row(text.tx, result.hash, result.link));
  if (result.escrow) body.append(row(text.escrow, result.escrow, result.escrowLink));
  if (result.ruleId != null) body.append(row('rule', String(result.ruleId)));
  if (result.signerId != null) body.append(row('signer', String(result.signerId)));
  if (result.warning) body.append(row('warning', result.warning));
  if (result.views) {
    lastFleet = { ...lastFleet, views: result.views, tw: lastFleet?.tw };
    renderViews(result.views, lastFleet);
  }
}

function hashLine(label: string | undefined, hash: string | null | undefined): string {
  if (!hash) return '—';
  const short = `${hash.slice(0, 16)}…`;
  return label ? `${label} · ${short}` : short;
}

function renderViews(views: Views | undefined, state: FleetState | undefined) {
  const text = t();
  const list = $('perm');
  list.replaceChildren();
  const status = views?.ruleStatus ?? '—';
  list.append(
    row(text.account, state?.account ?? '—'),
    row(text.resolved, hashLine(views?.resolved?.label, views?.resolved?.hash)),
    row(text.pinned, hashLine(views?.rulePinned?.label, views?.rulePinned?.hash)),
    row(text.status, status),
    row(text.revoked, `A ${views?.revoked?.A ? 'yes' : 'no'} · B ${views?.revoked?.B ? 'yes' : 'no'}`),
    row(text.receiver, state?.tw?.receiver ?? '—'),
    row(text.escrow, state?.tw?.escrow ?? '—'),
  );
  const badge = document.createElement('p');
  badge.className = `badge ${status.toLowerCase()}`;
  badge.textContent = status;
  list.prepend(badge);
}

async function loadState() {
  const text = t();
  const status = $('server-status');
  try {
    await health();
    const state = await fleet();
    lastFleet = state;
    status.classList.remove('error');
    status.textContent = `${text.serverUp} ${state.account ?? ''}`;
    renderViews(state.views, state);
  } catch (error) {
    status.classList.add('error');
    status.textContent = text.serverDown;
    $('perm').replaceChildren(row(text.status, error instanceof Error ? error.message : text.serverDown));
  }
}

async function onAction(button: HTMLButtonElement) {
  if (busy) return;
  const name = button.dataset.action;
  if (!name) return;
  const body = button.dataset.body ? (JSON.parse(button.dataset.body) as Record<string, unknown>) : {};
  setBusy(true);
  $('result').hidden = false;
  $('result-status').classList.remove('error');
  $('result-status').textContent = t().waiting;
  try {
    const result = await runAction(name, body);
    const failed = result.outcome === 'error' || result.outcome === 'blocked-unconfirmed';
    showResult(result, failed);
  } catch (error) {
    showResult({ error: error instanceof Error ? error.message : 'request failed', outcome: 'error' }, true);
  } finally {
    setBusy(false);
  }
}

function boot() {
  applyCopy();
  show('account');
  $('lang').addEventListener('click', () => {
    lang = lang === 'en' ? 'es' : 'en';
    localStorage.setItem(langKey, lang);
    applyCopy();
  });
  for (const tab of document.querySelectorAll<HTMLButtonElement>('.tab')) {
    tab.addEventListener('click', () => show(tab.dataset.screen ?? 'account'));
  }
  $('create').addEventListener('click', async () => {
    $('create-status').classList.remove('error');
    $('create-status').textContent = t().waiting;
    try {
      passkey = await createPasskey();
      $('pubkey').textContent = hex(passkey.publicKey);
      $('cred').textContent = hex(passkey.credentialId);
      $('created').hidden = false;
      $<HTMLButtonElement>('add-signer').disabled = false;
      $('create-status').textContent = t().passkeyReady;
    } catch (error) {
      passkey = null;
      $('created').hidden = true;
      $<HTMLButtonElement>('add-signer').disabled = true;
      $('create-status').classList.add('error');
      $('create-status').textContent = error instanceof Error ? error.message : t().passkeyFail;
    }
  });
  $<HTMLButtonElement>('add-signer').addEventListener('click', async () => {
    if (!passkey || busy) return;
    setBusy(true);
    $('result').hidden = false;
    $('result-status').classList.remove('error');
    $('result-status').textContent = t().waiting;
    try {
      const result = await runAction('add-signer', {
        publicKey: hex(passkey.publicKey),
        credentialId: hex(passkey.credentialId),
      });
      showResult(result, result.outcome !== 'signer-added');
    } catch (error) {
      showResult({ error: error instanceof Error ? error.message : 'request failed', outcome: 'error' }, true);
    } finally {
      setBusy(false);
    }
  });
  $('refresh').addEventListener('click', () => void loadState());
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-action]')) {
    button.addEventListener('click', () => void onAction(button));
  }
  void loadState();
}

boot();
