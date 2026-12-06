import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
test('documentation loads no external active resources', async () => {
  const html = await readFile(new URL('../docs/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /<(?:script|iframe|img)\b/i);
  assert.doesNotMatch(html, /<link[^>]+https?:/i);
  assert.match(html, /default-src 'none'/);
  const css = await readFile(new URL('../docs/style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /@import|https?:\/\//);
});
