// Short visual confirmations in a corner. Screen readers already hear the same result through #live,
// so the stack is aria-hidden to avoid saying it twice.
import { h, icon, type IconName } from './dom';

export type ToastTone = 'ok' | 'bad' | 'warn' | 'error';

const ICON: Record<ToastTone, IconName> = { ok: 'check', bad: 'shield', warn: 'question', error: 'alert' };

function stack(): HTMLElement {
  let node = document.getElementById('toasts');
  if (!node) {
    node = h('div', { id: 'toasts', class: 'toasts', 'aria-hidden': 'true' });
    document.body.append(node);
  }
  return node;
}

export function toast(tone: ToastTone, title: string, body?: string | Node | null): void {
  const node = h('div', { class: 'toast', 'data-tone': tone },
    h('span', { class: 'toast-icon' }, icon(ICON[tone])),
    h('div', { class: 'toast-text' }, h('p', { class: 'toast-title' }, title), body ? h('div', { class: 'toast-body' }, body) : null));
  const list = stack();
  list.append(node);
  while (list.children.length > 3) list.firstElementChild?.remove();
  const close = () => {
    node.classList.add('is-out');
    window.setTimeout(() => node.remove(), 260);
  };
  window.setTimeout(close, 4600);
  node.addEventListener('click', close);
}
