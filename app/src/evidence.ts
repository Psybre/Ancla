// Recorded evidence: the 10 December 2026 testnet rehearsal of the three acts
// (docs/internal/handoff/2026-12-10-T-13-rehearsal.md and docs/DEMO.md). Every block code here was read
// from the diagnostic events of a transaction in a ledger. Do not add rows that are not in those files.
import type { CopyKey } from './copy';

/** 'pass', 'gap' (passes on purpose, to show the bypass) or the contract code that blocked it. */
export type EvidenceResult = 'pass' | 'gap' | number;
export type EvidenceRow = { title: CopyKey; result: EvidenceResult; tx: string; note?: CopyKey };
export type EvidenceAct = { id: 'act1' | 'act2' | 'act3'; num: CopyKey; title: CopyKey; summary: CopyKey; rows: EvidenceRow[] };

export const EVIDENCE: EvidenceAct[] = [
  {
    id: 'act1',
    num: 'tabAct1Num',
    title: 'tabAct1Name',
    summary: 'evAct1Sum',
    rows: [
      { title: 's1Withdraw', result: 'pass', tx: '4dbdb59744cbdc4dd10f4d0ec8b4cd552683a21f652ec867f53ec31bfcd2864e' },
      { title: 's1Flip', result: 'pass', tx: 'b804aa27b330b84f3e983f5eae6b72fd5e330dab1d620ef89d5b1a95ec41a57d', note: 'evNoEvent' },
      { title: 's1Replay', result: 3, tx: 'ee44cbd4cfca6f9e01cf682794164669a7bc648535d00786db3560450217d44b' },
      { title: 's1Repin', result: 'pass', tx: '4b6e224d440768e8ad29933ed3ae3c8662e06e3cd9579ed970bdde9e294bc973' },
      { title: 's1Withdraw2', result: 'pass', tx: '115db96c64cc351567de7c5634b9aefec695b155919285fc388d637455070442' },
    ],
  },
  {
    id: 'act2',
    num: 'tabAct2Num',
    title: 'tabAct2Name',
    summary: 'evAct2Sum',
    rows: [
      { title: 's2Revoke', result: 'pass', tx: 'f9aa054e994f62a1befe9a0c46cfa988120c73837a3ee1e14d147e8885f7b3b1' },
      { title: 's2Withdraw', result: 4, tx: '830b9a08ca07dffca8ff9aaac4b8b8f07c06aa0f2ce606f1651a6cfdc3eb8a54' },
      { title: 's2Rule', result: 'pass', tx: '050e66109a6df852851bbf9c2a7a8779cbb651c9f1dc76b05e6f5c95beb9a59a' },
      { title: 's2Bypass', result: 'gap', tx: 'b6373d261e7a5b83bd866b4ea5eafe6b07f975993380e61fafef2a0e07b058d8' },
      { title: 's2AccountPin', result: 'pass', tx: '0872f287cc2fa765464ed6ce64c98c78c8b6cd388757af56470ef2478fb6178e' },
      { title: 's2Closed', result: 102, tx: '8d4e5cdb0f633f0811317f4cb609af949f8ab97c4abecf96f57b46cb89079ea5' },
    ],
  },
  {
    id: 'act3',
    num: 'tabAct3Num',
    title: 'tabAct3Name',
    summary: 'evAct3Sum',
    rows: [
      { title: 'evBaseline', result: 'pass', tx: '2846f6a2057ea6e323cc404ae4a664addfe3898a475bcd8d8007944e2b89190a' },
      { title: 's3ReleaseNoPin', result: 107, tx: 'df49da446e764e03c3bee3075d0b2b5eec04b736346050f9b8e8ea6f05bc584c' },
      { title: 's3Flip', result: 'pass', tx: '107a8091f1ed3246d80d9dfd79e747acdd4731175441b82b16ffb86b4275ee64' },
      { title: 's3ReleaseChanged', result: 109, tx: '69a058f5463f9b80acbbef8a039aca691ce9b31e0bd04c1708d74568483b89b5' },
      { title: 's3RepinB', result: 'pass', tx: '03044274d02381cc48d309f0a6d17b06b84fccba72681f90802a62f9b5bbb0fa' },
      { title: 's3Release', result: 'pass', tx: '43bbb9a264a91995423d2513e5a70bd979b8b84c4d4ad788f42e7364a5666378', note: 'evReceived' },
    ],
  },
];

export const EVIDENCE_TX_COUNT = EVIDENCE.reduce((n, act) => n + act.rows.length, 0);
export const EVIDENCE_CODES = [...new Set(EVIDENCE.flatMap((act) => act.rows.map((r) => r.result)).filter((r): r is number => typeof r === 'number'))];
