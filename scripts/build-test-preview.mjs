// Baut eine strikt getrennte Testvorschau (Begleiter, Erststart, Beispiele) aus dem aktuellen Code.
// Start: node scripts/build-test-preview.mjs [Zielordner]   (Standard: dist/test)
// Der Ordner wird z. B. als /tagwerk/test/ veröffentlicht. Er ist eigenständig (relative URLs) und
// – eigene Speicherschlüssel „tagwerk-test:…“: liest und schreibt nie die normalen Lebenswerk-Daten,
// – registriert keinen Service Worker, hat kein Manifest (nicht installierbar),
// – hat keinen Dropbox-Sync (kein App-Key, keine Verbindung zu Dropbox erlaubt).

import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const ROOT = fileURLToPath(new URL('../', import.meta.url));

export const TEST_PREFIX = 'tagwerk-test:';

function must(text, from, to, file) {
  if (!text.includes(from)) throw new Error(`Testvorschau: „${from.slice(0, 40)}…“ nicht gefunden in ${file}`);
  return text.split(from).join(to);
}

export function buildTestPreview(out = resolve(ROOT, 'dist/test')) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(resolve(out, 'js'), { recursive: true });
  mkdirSync(resolve(out, 'css'), { recursive: true });
  mkdirSync(resolve(out, 'icons'), { recursive: true });

  for (const file of readdirSync(resolve(APP, 'js'))) {
    let js = readFileSync(resolve(APP, 'js', file), 'utf8');
    js = js.replace(/(['"`])tagwerk:/g, `$1${TEST_PREFIX}`);
    if (file === 'config.js') js = js.replace(/export const DROPBOX_APP_KEY = '[^']*';/, "export const DROPBOX_APP_KEY = ''; // Testvorschau: kein Sync");
    if (file === 'app.js') {
      js = must(js, 'async function registerServiceWorker() {\n', 'async function registerServiceWorker() {\n  return; // Testvorschau: kein Service Worker\n', file);
    }
    if (/(['"`])tagwerk:/.test(js)) throw new Error(`Testvorschau: regulärer Schlüssel in ${file}`);
    writeFileSync(resolve(out, 'js', file), js);
  }

  writeFileSync(
    resolve(out, 'js', 'test-preview.js'),
    `// Nur Testvorschau: Testdaten löschen und neu beginnen (Erststart erneut sehen).
document.getElementById('test-reset')?.addEventListener('click', () => {
  for (const key of Object.keys(localStorage)) if (key.startsWith('${TEST_PREFIX}')) localStorage.removeItem(key);
  location.replace(location.pathname);
});
`,
  );

  const css = readFileSync(resolve(APP, 'css/app.css'), 'utf8');
  writeFileSync(
    resolve(out, 'css/app.css'),
    `${css}
/* Nur Testvorschau */
.test-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 10px;
  padding: 6px 12px;
  padding-top: max(6px, env(safe-area-inset-top));
  background: #fff4d6;
  color: #5c4300;
  font-size: 0.8125rem;
  text-align: center;
}
.test-banner button {
  min-height: 32px;
  padding: 4px 10px;
  border: 1px solid currentColor;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
}
`,
  );
  cpSync(resolve(APP, 'icons/favicon-32.png'), resolve(out, 'icons/favicon-32.png'));

  let html = readFileSync(resolve(APP, 'index.html'), 'utf8');
  html = html.replace(/ connect-src [^;]*;/, " connect-src 'self';");
  html = html.replace(/\n\s*<link rel="manifest"[^>]*>/, '');
  html = html.replace(/\n\s*<link rel="apple-touch-icon"[^>]*>/, '');
  html = html.replace(/\n\s*<link rel="icon" href="icons\/icon-192.png"[^>]*>/, '');
  html = html.replace(/\n\s*<meta name="(mobile-web-app-capable|apple-mobile-web-app-[^"]*)"[^>]*>/g, '');
  html = must(html, '<title>Lebenswerk</title>', '<title>Lebenswerk – Testvorschau</title>\n  <meta name="robots" content="noindex">', 'index.html');
  html = must(
    html,
    '<body>\n',
    '<body>\n  <div class="test-banner" role="note">Testvorschau – eigene Testdaten, keine echten Lebenswerk-Daten, kein Sync. <button type="button" id="test-reset">Neu beginnen</button></div>\n',
    'index.html',
  );
  html = must(html, '<script type="module" src="js/app.js"></script>', '<script type="module" src="js/app.js"></script>\n  <script type="module" src="js/test-preview.js"></script>', 'index.html');
  writeFileSync(resolve(out, 'index.html'), html);
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`Testvorschau gebaut: ${buildTestPreview(process.argv[2] ? resolve(process.argv[2]) : undefined)}`);
}
