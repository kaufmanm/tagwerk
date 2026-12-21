import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildTestPreview } from '../scripts/build-test-preview.mjs';

test('Testvorschau ist strikt getrennt (Speicher, Service Worker, Dropbox)', () => {
  const out = buildTestPreview(join(mkdtempSync(join(tmpdir(), 'tw-')), 'test'));
  const files = readdirSync(join(out, 'js'));
  for (const f of files) {
    const js = readFileSync(join(out, 'js', f), 'utf8');
    assert.doesNotMatch(js, /['"`]tagwerk:/, `regulärer Schlüssel in ${f}`);
  }
  assert.match(readFileSync(join(out, 'js/store.js'), 'utf8'), /'tagwerk-test:data:v2'/);
  assert.match(readFileSync(join(out, 'js/config.js'), 'utf8'), /DROPBOX_APP_KEY = ''/);
  assert.match(readFileSync(join(out, 'js/app.js'), 'utf8'), /registerServiceWorker\(\) \{\n {2}return;/);
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /rel="manifest"|dropboxapi|sw\.js/);
  assert.doesNotMatch(html, /(src|href)="\//, 'nur relative URLs');
  assert.ok(!readdirSync(out).includes('sw.js'));
});
