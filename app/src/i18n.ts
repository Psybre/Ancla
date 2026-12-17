import { copy, type CopyKey, type Lang } from './copy';

const KEY = 'ancla-lang';

function initial(): Lang {
  const stored = localStorage.getItem(KEY);
  if (stored === 'en' || stored === 'es') return stored;
  return navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en';
}

let current: Lang = initial();
const listeners: Array<() => void> = [];

export const getLang = (): Lang => current;
export const locale = (): string => (current === 'es' ? 'es-CR' : 'en-US');

export function t(key: CopyKey): string {
  return copy[current][key];
}

/** t() with `{name}` placeholders. */
export function fmt(key: CopyKey, vars: Record<string, string | number>): string {
  return t(key).replace(/\{(\w+)\}/g, (_m, name: string) => String(vars[name] ?? `{${name}}`));
}

export function setLang(next: Lang): void {
  if (next === current) return;
  current = next;
  localStorage.setItem(KEY, next);
  for (const listener of listeners) listener();
}

export function onLang(listener: () => void): void {
  listeners.push(listener);
}

/** Fills static markup: data-i (text), data-i-aria (aria-label), data-i-title (title). */
export function applyStatic(root: ParentNode = document): void {
  document.documentElement.lang = current;
  for (const node of root.querySelectorAll<HTMLElement>('[data-i]')) node.textContent = t(node.dataset.i as CopyKey);
  for (const node of root.querySelectorAll<HTMLElement>('[data-i-aria]')) node.setAttribute('aria-label', t(node.dataset.iAria as CopyKey));
  for (const node of root.querySelectorAll<HTMLElement>('[data-i-title]')) node.title = t(node.dataset.iTitle as CopyKey);
}
