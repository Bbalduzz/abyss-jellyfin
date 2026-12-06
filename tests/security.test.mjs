import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const paths = ['abyss.css','styles/abyss-je.css','styles/abyss-lite.css','styles/abyss-mbe.css','scripts/spotlight/spotlight.html','scripts/spotlight/spotlight.css','scripts/spotlight/spotlight.js','scripts/spotlight/spotlight-loader.js'];
test('runtime contains no external network destinations or update checks', async () => {
  for (const path of paths) {
    const data = (await read(path)).replaceAll('http://www.w3.org/2000/svg', '');
    assert.doesNotMatch(data, /https?:\/\/[a-z0-9][a-z0-9.-]+\.[a-z]{2,}/i, path);
    assert.doesNotMatch(data, /api\.github\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com|checkForUpdate/, path);
  }
});
test('Spotlight CSP and frame validation remain restrictive', async () => {
  const html = await read('scripts/spotlight/spotlight.html');
  const loader = await read('scripts/spotlight/spotlight-loader.js');
  const script = await read('scripts/spotlight/spotlight.js');
  assert.match(html, /default-src 'none'/);
  assert.match(html, /connect-src 'self'/);
  assert.match(html, /script-src 'self'/);
  assert.doesNotMatch(html, /<script\s*>/);
  assert.match(script, /redirect: 'error'/);
  assert.match(script, /mode: 'same-origin'/);
  assert.match(loader, /event\.origin !== window\.location\.origin/);
  assert.match(loader, /parsed\.protocol !== "blob:"/);
  assert.doesNotMatch(loader, /targetOrigin\s*=\s*"\*"/);
});
test('local fetch wrapper rejects foreign origins and reverse-proxy prefix escapes', async () => {
  const script = await read('scripts/spotlight/spotlight.js');
  const source = script.slice(script.indexOf('function fetchLocal('), script.indexOf('\n\t\t\tasync function fetchJson('));
  assert.ok(source.includes('return fetch'));
  const calls = [];
  const context = { URL, window: { location: { origin: 'https://media.example', href: 'https://media.example/jellyfin/web/abyss-hardened/spotlight.html' } }, base: 'https://media.example/jellyfin', userId: 'test', sessionCurrent: () => true, invalidateSession: () => {}, headers: { Authorization: 'test-token' }, fetch: (...args) => { calls.push(args); } };
  vm.runInNewContext(source, context);
  assert.throws(() => context.fetchLocal('https://outside.example/Users'));
  assert.throws(() => context.fetchLocal('https://media.example/Users'));
  assert.throws(() => context.fetchLocal('https://user:pass@media.example/jellyfin/Users'));
  assert.throws(() => context.fetchLocal('https://media.example/jellyfin/System/Info'));
  assert.throws(() => context.fetchLocal('https://media.example/jellyfin/Users/other/Items'));
  assert.throws(() => context.fetchLocal('https://media.example/jellyfin/Shows/NextUp?UserId=other'));
  context.fetchLocal('https://media.example/jellyfin/Users/test/Items');
  assert.equal(calls[0][1].method, 'GET');
  assert.equal(calls[0][1].cache, 'no-store');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].redirect, 'error');
  assert.equal(calls[0][1].mode, 'same-origin');
  context.sessionCurrent = () => false;
  context.DOMException = DOMException;
  assert.throws(() => context.fetchLocal('https://media.example/jellyfin/Users/test/Items'), { name: 'AbortError' });
  assert.equal(calls.length, 1);
});
