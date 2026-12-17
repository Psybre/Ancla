// One reusable chip for contract error codes: number + meaning in text, and an accessible tooltip with the detail.
import { CODES } from '../codes';
import { getLang, fmt, t } from '../i18n';
import { codeOf } from '../outcome';
import { h, nextId } from './dom';

export function codeChip(errorCode: string | number | null | undefined): HTMLElement | null {
  if (errorCode == null || errorCode === '') return null;
  const code = codeOf(errorCode);
  const info = code == null ? undefined : CODES[code];
  const tipId = nextId('tip');
  const lang = getLang();

  const label = code == null ? String(errorCode) : `#${code}`;
  const meaning = info ? info.short[lang] : code == null ? t('hostError') : t('contractError');
  const detail = info ? `${info.name}. ${info.long[lang]}` : code == null ? t('hostErrorLong') : fmt('contractErrorLong', { code });

  const tip = h('span', { class: 'tip', role: 'tooltip', id: tipId }, detail);
  const chip = h('span', {
    class: 'chip',
    'data-tone': info?.tone ?? 'neutral',
    tabindex: 0,
    'aria-describedby': tipId,
  },
  h('span', { class: 'chip-code mono' }, label),
  h('span', { class: 'chip-text' }, meaning),
  tip);

  // WCAG 1.4.13: the tooltip can be dismissed without moving focus or pointer.
  chip.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') chip.dataset.dismissed = '';
  });
  // Anchor the tooltip to the right edge when it would leave the viewport.
  const place = () => {
    delete chip.dataset.flip;
    requestAnimationFrame(() => {
      if (tip.getBoundingClientRect().right > document.documentElement.clientWidth - 8) chip.dataset.flip = '';
    });
  };
  chip.addEventListener('mouseenter', place);
  chip.addEventListener('focus', place);
  const reset = () => delete chip.dataset.dismissed;
  chip.addEventListener('blur', reset);
  chip.addEventListener('mouseleave', reset);
  return chip;
}
