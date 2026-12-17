import { describe, expect, it } from 'vitest';
import { CODES } from './codes';
import { copy } from './copy';

const all = [
  ...Object.values(copy.en),
  ...Object.values(copy.es),
  ...Object.values(CODES).flatMap((c) => [c.short.en, c.short.es, c.long.en, c.long.es]),
];

describe('copy', () => {
  it('has the same keys in English and Spanish, none empty', () => {
    expect(Object.keys(copy.es).sort()).toEqual(Object.keys(copy.en).sort());
    for (const lang of ['en', 'es'] as const) {
      for (const [key, value] of Object.entries(copy[lang])) expect(value.trim(), `${lang}.${key}`).not.toBe('');
    }
  });

  it('keeps the same placeholders in both languages', () => {
    const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(copy.en) as Array<keyof typeof copy.en>) {
      expect(slots(copy.es[key]), key).toEqual(slots(copy.en[key]));
    }
  });

  it('never claims an audit, production readiness or mainnet, nor a discovered vulnerability', () => {
    const banned = /audit|auditad|production|producci[oó]n|mainnet|red principal|vulnerab|we discovered|descubrimos|guarantee|garantiza/i;
    for (const text of all) expect(text).not.toMatch(banned);
  });

  it('states the scope limit in both languages', () => {
    expect(copy.en.cmpScope).toMatch(/direct target/);
    expect(copy.es.cmpScope).toMatch(/destino directo/);
  });
});
