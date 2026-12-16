import { test } from 'node:test';
import assert from 'node:assert/strict';
import { corsHeaders, hostAllowed, originAllowed, PUBLISHED_ORIGIN } from './http-guard.mjs';

test('the published page and localhost are allowed; other sites are not', () => {
  assert.equal(originAllowed(undefined), true);
  assert.equal(originAllowed('http://127.0.0.1:4177'), true);
  assert.equal(originAllowed('http://localhost:4177'), true);
  assert.equal(originAllowed(PUBLISHED_ORIGIN), true);
  assert.equal(originAllowed('https://example.test'), false);
  assert.equal(originAllowed('https://example.test', 'https://example.test'), true);
});

test('only a loopback Host is accepted', () => {
  assert.equal(hostAllowed('127.0.0.1:8787'), true);
  assert.equal(hostAllowed('localhost:8787'), true);
  assert.equal(hostAllowed('ancla-mu.vercel.app'), false);
  assert.equal(hostAllowed(''), false);
});

test('a private-network preflight is allowed to reach loopback', () => {
  const headers = corsHeaders(PUBLISHED_ORIGIN, { privateNetwork: true });
  assert.equal(headers['access-control-allow-origin'], PUBLISHED_ORIGIN);
  assert.equal(headers['access-control-allow-private-network'], 'true');
  assert.equal(headers['access-control-allow-methods'], 'GET,POST,OPTIONS');
});
