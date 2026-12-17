// Truncated hashes and addresses with a copy button, and stellar.expert links.
import { truncate } from '../format';
import { fmt, t } from '../i18n';
import { h, icon, setIcon } from './dom';
import { announce } from './live';

const EXPERT = 'https://stellar.expert/explorer/testnet';
export const txUrl = (hash: string) => `${EXPERT}/tx/${hash}`;
export const contractUrl = (address: string) => `${EXPERT}/contract/${address}`;

async function writeClipboard(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

/** Copy button for a full value. Shows "Copied" for a moment and announces it. */
export function copyButton(value: string): HTMLButtonElement {
  const glyph = icon('copy');
  const button = h('button', { type: 'button', class: 'copy', 'aria-label': t('copyAria'), title: t('copy') }, glyph);
  let timer = 0;
  button.addEventListener('click', async () => {
    const ok = await writeClipboard(value);
    window.clearTimeout(timer);
    button.dataset.state = ok ? 'copied' : 'failed';
    setIcon(glyph, ok ? 'check' : 'alert');
    button.title = t(ok ? 'copied' : 'copyFail');
    announce(t(ok ? 'copied' : 'copyFail'));
    timer = window.setTimeout(() => {
      delete button.dataset.state;
      setIcon(glyph, 'copy');
      button.title = t('copy');
    }, 1600);
  });
  return button;
}

/**
 * `a1b2…9f0e` in monospace, the full value in title and aria-label, and a copy button.
 * With href, the short value is a link that opens stellar.expert in a new tab.
 */
export function hashValue(value: string, opts: { href?: string | null; head?: number; tail?: number } = {}): HTMLElement {
  const short = truncate(value, opts.head, opts.tail);
  const label = fmt('fullValue', { value });
  const text = opts.href
    ? h('a', { class: 'mono ext', href: opts.href, target: '_blank', rel: 'noopener noreferrer', title: value, 'aria-label': `${label} ${t('opensNew')}` },
      short, icon('external', 'icon icon-ext'))
    : h('code', { class: 'mono', title: value, 'aria-label': label }, short);
  return h('span', { class: 'hashval' }, text, copyButton(value));
}
