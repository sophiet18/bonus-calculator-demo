import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyStaticLocale, moneyZh, zhSummary } from './i18n.js';
import { calculate, nscBreakdown } from './calculator.js';
import { samples } from './rules.js';

test('all static translations are nonempty and round-trip to their English text', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const matches = [...html.matchAll(/<([a-z][\w-]*)\b[^>]*\bdata-zh="([^"]*)"[^>]*>([^<]*)<\/\1>/gi)];
  assert.equal(matches.length, [...html.matchAll(/\bdata-zh="/g)].length);
  const elements = matches.map(([, , chinese, english]) => {
    assert.ok(chinese.trim());
    assert.ok(english.trim());
    return { dataset: { zh: chinese }, textContent: english };
  });
  const label = {
    dataset: { zhAria: '語言' },
    value: 'Language',
    getAttribute() { return this.value; },
    setAttribute(_name, value) { this.value = value; }
  };
  const root = { querySelectorAll: selector => selector === '[data-zh]' ? elements : [label] };
  const original = elements.map(element => element.textContent);
  applyStaticLocale(root, 'zh-HK');
  assert.deepEqual(elements.map(element => element.textContent), elements.map(element => element.dataset.zh));
  assert.equal(label.value, '語言');
  applyStaticLocale(root, 'en');
  assert.deepEqual(elements.map(element => element.textContent), original);
  assert.equal(label.value, 'Language');
});

test('Chinese results cover all routes and shortfalls without untranslated English', () => {
  const variants = [
    ...samples,
    { ...samples[0], hpCases: '8' },
    { ...samples[0], persistency: '80', netCases: '0', hpCases: '0', lifeAfyp: '0' }
  ];
  const results = variants.map(record => calculate(record, 'zh-HK'));
  for (const result of results) {
    const text = [nscBreakdown(result, 'zh-HK'), ...result.gateLines.map(line => line.text),
      ...result.messageParts, zhSummary(1, Number(result.eligible), result.bonusCents)].join(' ');
    const unexpected = text.replace(/NSC|AFYP|H&P|HK\$|CSV|JPG|EX-\d+/g, '').match(/[A-Za-z]+/g);
    assert.equal(unexpected, null, text);
  }
  assert.match(results[1].gateLines[0].text, /健康及危疾產品路徑/);
  assert.match(results[2].gateLines[0].text, /均衡產品路徑/);
  assert.match(results.at(-1).gateLines.at(-1).text, /人壽業績路徑.*健康及危疾產品路徑.*均衡產品路徑/);
});

test('Chinese money omits only zero fractions and preserves cents', () => {
  assert.equal(moneyZh(123400), 'HK$1,234');
  assert.equal(moneyZh(123401), 'HK$1,234.01');
  assert.equal(moneyZh(123450), 'HK$1,234.5');
});

test('README language links point to each other and company spelling is consistent', () => {
  const englishReadme = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  const chineseReadme = readFileSync(new URL('./README.zh-HK.md', import.meta.url), 'utf8');
  assert.ok(englishReadme.includes('[繁體中文（香港）](README.zh-HK.md)'));
  assert.ok(chineseReadme.includes('[English](README.md)'));
  assert.ok(!englishReadme.includes('示範辦公服務'));
  assert.ok(!chineseReadme.includes('示範辦公服務'));
});
