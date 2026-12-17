// Pure formatting helpers (tested in format.test.ts).

/** `a1b2…9f0e`. Values short enough are returned whole. */
export function truncate(value: string, head = 4, tail = 4): string {
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

/** Splits a hex hash into fixed groups for reading (64 hex → 8 groups of 8). */
export function groups(value: string, size = 8): string[] {
  const out: string[] = [];
  for (let i = 0; i < value.length; i += size) out.push(value.slice(i, i + size));
  return out;
}

/** true at each index where `a` and `b` differ (case-insensitive). Indexes past the shorter one differ. */
export function diffMask(a: string, b: string): boolean[] {
  const length = Math.max(a.length, b.length);
  const mask: boolean[] = [];
  for (let i = 0; i < length; i += 1) mask.push((a[i] ?? '').toLowerCase() !== (b[i] ?? '').toLowerCase());
  return mask;
}

const STROOPS_PER_XLM = 10_000_000n;

/** Stroops (integer string or number) to an XLM amount string, up to 7 decimals, locale separators. */
export function formatXlm(stroops: string | number | bigint, locale: string): string {
  let value: bigint;
  try {
    value = BigInt(stroops);
  } catch {
    return String(stroops);
  }
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / STROOPS_PER_XLM;
  const frac = (abs % STROOPS_PER_XLM).toString().padStart(7, '0').replace(/0+$/, '');
  const decimal = new Intl.NumberFormat(locale).format(1.5).charAt(1);
  const wholeText = new Intl.NumberFormat(locale).format(whole);
  return `${negative ? '−' : ''}${wholeText}${frac ? decimal + frac : ''}`;
}
