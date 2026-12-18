// Page motion: reveal on scroll, count-up numbers, a pointer spotlight on cards, the active nav link and the
// scroll progress line. Everything respects prefers-reduced-motion and leaves the content visible without JS.

export const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Adds .is-in to [data-reveal] nodes as they enter the viewport. Siblings stagger through --d. */
export function initReveal(): void {
  const nodes = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
  if (reducedMotion() || !('IntersectionObserver' in window)) {
    for (const node of nodes) node.classList.add('is-in');
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  for (const node of nodes) observer.observe(node);
}

/** Counts [data-count] numbers up from 0 the first time they are seen. */
export function initCountUp(): void {
  const nodes = [...document.querySelectorAll<HTMLElement>('[data-count]')];
  const finish = (node: HTMLElement) => { node.textContent = node.dataset.count ?? ''; };
  if (reducedMotion() || !('IntersectionObserver' in window)) {
    nodes.forEach(finish);
    return;
  }
  const run = (node: HTMLElement) => {
    const target = Number(node.dataset.count);
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 1100);
      node.textContent = String(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      run(entry.target as HTMLElement);
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.6 });
  for (const node of nodes) {
    node.textContent = '0';
    observer.observe(node);
  }
}

/** Cards with .spot get --mx/--my under the pointer, for a soft light that follows it. */
export function initSpotlight(): void {
  if (reducedMotion() || !window.matchMedia('(hover: hover)').matches) return;
  document.addEventListener('pointermove', (event) => {
    const card = (event.target as Element | null)?.closest?.<HTMLElement>('.spot');
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${event.clientX - box.left}px`);
    card.style.setProperty('--my', `${event.clientY - box.top}px`);
  }, { passive: true });
}

/** Marks the nav link of the section in view with aria-current, and moves the scroll progress line. */
export function initScrollUi(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.nav-links a[href^="#"]')];
  const sections = links
    .map((link) => document.getElementById(link.hash.slice(1)))
    .filter((node): node is HTMLElement => node !== null);
  const bar = document.getElementById('scroll-line');
  const nav = document.querySelector<HTMLElement>('.nav');
  let ticking = false;
  const update = () => {
    ticking = false;
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar?.style.setProperty('--p', String(max > 0 ? y / max : 0));
    nav?.toggleAttribute('data-scrolled', y > 8);
    let current: HTMLElement | undefined;
    for (const section of sections) if (section.getBoundingClientRect().top <= window.innerHeight * 0.35) current = section;
    for (const link of links) {
      if (current && link.hash === `#${current.id}`) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  };
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });
  update();
}

const HEX = '0123456789abcdef';

/**
 * Replaces the text of `node` with `to`, scrambling characters that change from left to right.
 * `render` receives the visible string on every frame, so the caller can add diff marks.
 */
export function scramble(from: string, to: string, render: (text: string, settled: boolean) => void, duration = 700): () => void {
  if (reducedMotion() || from === to) {
    render(to, true);
    return () => {};
  }
  let frame = 0;
  const start = performance.now();
  const tick = (now: number) => {
    const p = Math.min(1, (now - start) / duration);
    const settledUpTo = Math.floor(p * to.length);
    let text = '';
    for (let i = 0; i < to.length; i += 1) {
      if (i < settledUpTo || to[i] === from[i] || to[i] === ' ') text += to[i];
      else text += HEX[Math.floor(Math.random() * 16)];
    }
    render(text, p >= 1);
    if (p < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
