import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pkceChallenge } from '../app/js/dropbox.js';

const app = new URL('../app/', import.meta.url);

test('PKCE-Challenge entspricht dem Beispiel aus RFC 7636', async () => {
  assert.equal(
    await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  );
});

test('Service Worker kennt alle App-Dateien (Offline-Betrieb)', () => {
  const sw = readFileSync(new URL('sw.js', app), 'utf8');
  const assets = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const path of assets) {
    if (path !== './') assert.ok(existsSync(new URL(path, app)), `fehlt: ${path}`);
  }
  for (const dir of ['js', 'css', 'icons']) {
    for (const file of readdirSync(new URL(`${dir}/`, app))) {
      assert.ok(assets.includes(`${dir}/${file}`), `nicht im Service Worker: ${dir}/${file}`);
    }
  }
});

test('Manifest ist gültig und verweist auf vorhandene Icons', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', app), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  for (const icon of manifest.icons) assert.ok(existsSync(new URL(icon.src, app)), icon.src);
});
