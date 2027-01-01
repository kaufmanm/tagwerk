import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../app/js/i18n.js', import.meta.url), 'utf8').replace(/^export /gm, '');
function moduleFor(languages, preferences = '{}') {
  return runInNewContext(source + '\n;({ de, en, gsw, lang, locale, languageChoice, t, firstWeekday })', {
    navigator: { languages, language: languages[0] },
    localStorage: { getItem: () => preferences }, Intl,
  });
}
for (const [languages, prefs, expected] of [
  [['gsw-CH', 'de-CH'], '{}', 'gsw'],
  [['gsw'], '{}', 'gsw'],
  [['gsw_CH'], '{}', 'gsw'],
  [['de-CH'], '{}', 'de'],
  [['en-US', 'de'], '{}', 'en'],
  [['fr-CH', 'de-CH'], '{}', 'de'],
  [['en-US'], '{"language":"gsw"}', 'gsw'],
  [['gsw-CH'], '{"language":"de"}', 'de'],
  [['gsw-CH'], '{"language":"en"}', 'en'],
  [['gsw-CH'], '{"language":"invalid"}', 'gsw'],
  [['gsw-CH'], '{broken', 'gsw'],
  [['fr-FR'], '{}', 'en'],
]) {
  test(`Sprache: ${languages.join(',')} / ${prefs} → ${expected}`, () => {
    const m = moduleFor(languages, prefs);
    assert.equal(m.lang, expected);
    assert.equal(m.t('today'), {gsw: 'Hüt', de: 'Heute', en: 'Today'}[expected]);
    assert.equal(m.t('languageLabel'), 'Schwiitzertüütsch (Schwiiz)');
    if (expected === 'gsw') {
      assert.match(m.locale, /^(gsw-CH|de-CH)$/);
      assert.equal(m.firstWeekday, 1);
    }
  });
}
test('Alle Sprachwörterbücher: gleiche Schlüssel, Platzhalter und Farben', () => {
  const {de, en, gsw} = moduleFor(['gsw-CH']);
  const keys = Object.keys(de).sort();
  assert.deepEqual(Object.keys(en).sort(), keys);
  assert.deepEqual(Object.keys(gsw).sort(), keys);
  const placeholders = s => (s.match(/\{[^{}]+\}/g) ?? []).sort();
  for (const dict of [en, gsw]) for (const key of keys) {
    if (key === 'colors') assert.equal(dict[key].length, de[key].length);
    else {
      assert.equal(typeof dict[key], 'string', key);
      assert.ok(dict[key].trim(), key);
      assert.deepEqual(placeholders(dict[key]), placeholders(de[key]), key);
    }
  }
});
