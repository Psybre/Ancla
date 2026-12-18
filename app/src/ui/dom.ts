// Tiny DOM helpers. No framework: components are functions that build nodes once and update them in place.

export type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false || value == null) continue;
    node.setAttribute(name, value === true ? '' : String(value));
  }
  append(node, children);
  return node;
}

export function append(node: Node, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
}

const SVG = 'http://www.w3.org/2000/svg';

export type IconName =
  | 'anchor' | 'check' | 'x' | 'ban' | 'alert' | 'question' | 'copy' | 'external' | 'pen' | 'minus' | 'refresh' | 'dot'
  | 'shield' | 'arrow' | 'play' | 'pause' | 'terminal' | 'lock' | 'layers' | 'key' | 'github' | 'bot' | 'tag';

/** An icon from the sprite in index.html. Decorative: state is always also given in text. */
export function icon(name: IconName, className = 'icon'): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.appendChild(use);
  return svg;
}

export function setIcon(svg: SVGSVGElement, name: IconName): void {
  svg.querySelector('use')?.setAttribute('href', `#i-${name}`);
}

let uid = 0;
export const nextId = (prefix: string) => `${prefix}-${(uid += 1)}`;

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
}
