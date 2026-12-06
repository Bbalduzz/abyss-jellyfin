import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, mkdtemp, rm, symlink, chmod, stat, cp } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import test from 'node:test';

const root = fileURLToPath(new URL('../', import.meta.url));
const installer = join(root, 'install.py');
const hash = data => createHash('sha256').update(data).digest('hex');
const original = '<!doctype html><html><head><title>Jellyfin</title></head><body>test</body></html>\n';
const skip = process.platform === 'win32';
const run = (action, path, source = installer) =>
  spawnSync('python3', ['-I', source, action, ...(path ? [path] : [])], { encoding: 'utf8' });

test('manifest covers exactly the five installed assets', async () => {
  const sums = (await readFile(join(root, 'SHA256SUMS'), 'utf8')).trim().split('\n');
  const expected = new Set(['abyss.css', ...['spotlight.html','spotlight.css','spotlight.js','spotlight-loader.js'].map(x => 'scripts/spotlight/' + x)]);
  assert.equal(sums.length, expected.size);
  for (const line of sums) {
    const [sum, path] = line.split('  ');
    assert.ok(expected.delete(path), path);
    assert.equal(hash(await readFile(join(root, path))), sum, path);
  }
  assert.equal(expected.size, 0);
});

async function fixture(fn) {
  const dir = await mkdtemp(join(root, '.hardening-test-'));
  const web = join(dir, 'web');
  await mkdir(web, { mode: 0o755 });
  await writeFile(join(web, 'index.html'), original, { mode: 0o640 });
  try { await fn(dir, web); }
  finally { await rm(dir, { recursive: true, force: true }); }
}

test('offline installation and uninstall restore exact original index and permissions', { skip }, async () => {
  await fixture(async (dir, web) => {
    const index = join(web, 'index.html');
    const before = await stat(index);
    const install = run('install', web);
    assert.equal(install.status, 0, install.stderr);
    const html = await readFile(index, 'utf8');
    assert.match(html, /abyss-hardened\/abyss\.css/);
    assert.match(html, /abyss-hardened\/spotlight-loader\.js/);
    assert.equal((await stat(index)).mode & 0o777, before.mode & 0o777);
    assert.equal((await stat(join(dir, '.abyss-hardened-state-web'))).mode & 0o777, 0o700);
    assert.notEqual(run('install', web).status, 0);
    const uninstall = run('uninstall', web);
    assert.equal(uninstall.status, 0, uninstall.stderr);
    assert.equal(await readFile(index, 'utf8'), original);
    await assert.rejects(stat(join(web, 'abyss-hardened')));
  });
});

test('refuse symlinks and untrusted writable directories', { skip }, async () => {
  await fixture(async (dir, web) => {
    const link = join(dir, 'link');
    await symlink(web, link);
    assert.notEqual(run('install', link).status, 0);
    await chmod(web, 0o777);
    assert.notEqual(run('install', web).status, 0);
    await chmod(web, 0o755);
    const index = join(web, 'index.html');
    await rm(index);
    await writeFile(join(dir, 'other'), original);
    await symlink(join(dir, 'other'), index);
    assert.notEqual(run('install', web).status, 0);
    assert.equal(await readFile(join(dir, 'other'), 'utf8'), original);
  });
});

test('uninstall refuses to overwrite an upgraded index or remove modified assets', { skip }, async () => {
  await fixture(async (dir, web) => {
    const result = run('install', web);
    assert.equal(result.status, 0, result.stderr);
    const index = join(web, 'index.html');
    const patched = await readFile(index);
    await writeFile(index, 'new Jellyfin version');
    assert.notEqual(run('uninstall', web).status, 0);
    assert.equal(await readFile(index, 'utf8'), 'new Jellyfin version');
    await writeFile(index, patched);
    const css = join(web, 'abyss-hardened', 'abyss.css');
    await writeFile(css, 'modified asset');
    assert.notEqual(run('uninstall', web).status, 0);
    assert.equal(await readFile(css, 'utf8'), 'modified asset');
    assert.deepEqual(await readFile(index), patched);
  });
});

test('tampered source asset fails verification', { skip }, async () => {
  await fixture(async (dir) => {
    for (const path of ['install.py','SHA256SUMS','abyss.css','scripts/spotlight']) {
      const dst = join(dir, path);
      if (path.includes('/')) await mkdir(join(dir, 'scripts'), { recursive: true });
      await cp(join(root, path), dst, { recursive: true });
    }
    await writeFile(join(dir, 'abyss.css'), 'tampered');
    assert.notEqual(run('verify', undefined, join(dir, 'install.py')).status, 0);
  });
});
