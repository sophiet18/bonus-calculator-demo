import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, csvCell, makeCSV, parseCents } from './calculator.js';
import { readFileSync } from 'node:fs';
import { rules } from './rules.js';

const asAmount = cents => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
const baseline = { id: 'EX-001', name: 'Avery', role: 'Agent', netCases: '10', hpCases: '0',
  lifeAfyp: '80000.00', generalNsc: '20000.00', persistency: '88.0' };

function reference(record) {
  const cents = text => {
    const [whole, fraction = ''] = text.trim().split('.');
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  };
  const life = cents(record.lifeAfyp);
  const other = cents(record.generalNsc);
  const total = life + other;
  const health = Number(record.hpCases);
  const senior = record.role === 'Senior Manager and above';
  const eligible = senior ? Number(record.persistency) >= 80 : Number(record.persistency) >= 88 &&
    Number(record.netCases) >= 10 &&
    (life >= 8000000n || health >= 8 || (life >= 4000000n && health >= 4));
  const tiers = [[0n, 0], [10000000n, 8], [15000000n, 10], [20000000n, 12],
    [25000000n, 15], [30000000n, 18], [35000000n, 21], [40000000n, 24], [50000000n, 28]];
  let rate = 0;
  if (eligible) for (const [threshold, tierRate] of tiers) if (total >= threshold) rate = tierRate;
  return { lifeAfypCents: Number(life), generalNscCents: Number(other),
    combinedNscCents: Number(total), eligible, rate,
    bonusCents: Number((total * BigInt(rate) + 50n) / 100n) };
}

test('independent reference matches 2400 reproducible generated records in both locales', () => {
  let seed = 0x564f42;
  const random = max => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) % max;
  };
  const lifeValues = [0, 3999999, 4000000, 7999999, 8000000, 10000000, 25000000, 50000000, 100000000000];
  const hpValues = [0, 3, 4, 7, 8, 9];
  const persistencyValues = ['0', '79.9', '80.0', '87.9', '88.0', '100'];
  const rates = new Set(), roles = new Set(), routes = new Set(), eligibility = new Set();
  for (let i = 0; i < 2400; i++) {
    const life = i % 2 ? random(100000001) : lifeValues[random(lifeValues.length)];
    const other = i % 3 ? random(100000001) : lifeValues[random(lifeValues.length)];
    const record = { ...baseline, role: i % 2 ? 'Agent' : 'Senior Manager and above',
      netCases: String(random(16)), hpCases: String(hpValues[random(hpValues.length)]),
      persistency: persistencyValues[random(persistencyValues.length)],
      lifeAfyp: asAmount(life), generalNsc: asAmount(other) };
    const expected = reference(record);
    rates.add(expected.rate);
    roles.add(record.role);
    eligibility.add(expected.eligible);
    if (expected.lifeAfypCents >= 8000000) routes.add('life');
    else if (Number(record.hpCases) >= 8) routes.add('health');
    else if (expected.lifeAfypCents >= 4000000 && Number(record.hpCases) >= 4) routes.add('balanced');
    else routes.add('none');
    for (const locale of ['en', 'zh-HK']) {
      const actual = calculate(record, locale);
      for (const [key, value] of Object.entries(expected)) {
        assert.equal(actual[key], value, `case ${i}, ${locale}, ${key}: ${JSON.stringify(record)}`);
      }
    }
  }
  assert.deepEqual([...roles].sort(), ['Agent', 'Senior Manager and above']);
  assert.deepEqual([...eligibility].sort(), [false, true]);
  assert.deepEqual([...routes].sort(), ['balanced', 'health', 'life', 'none']);
  assert.deepEqual([...rates].sort((a, b) => a - b), rules.tiers.map(tier => tier.rate));
});

test('all tier and product route boundaries agree with the reference', () => {
  const senior = { ...baseline, role: 'Senior Manager and above', lifeAfyp: '0', persistency: '80' };
  for (const tier of rules.tiers) {
    for (const delta of [-1, 0, 1]) {
      const total = tier.thresholdCents + delta;
      if (total < 0) continue;
      const record = { ...senior, generalNsc: asAmount(total) };
      assert.equal(calculate(record).rate, reference(record).rate, `tier ${total}`);
    }
  }
  for (const boundary of [rules.agent.lifeRouteCents, rules.agent.balancedRouteCents]) {
    for (const delta of [-1, 0, 1]) for (const hpCases of [0, 3, 4, 7, 8, 9]) {
      const record = { ...baseline, lifeAfyp: asAmount(boundary + delta), hpCases: String(hpCases) };
      assert.equal(calculate(record).eligible, reference(record).eligible);
    }
  }
  for (const hpCases of [3, 4, 5, 7, 8, 9]) {
    const record = { ...baseline, lifeAfyp: '0', hpCases: String(hpCases) };
    assert.equal(calculate(record).eligible, reference(record).eligible);
  }
  for (const role of ['Agent', 'Senior Manager and above']) {
    for (const persistency of ['0', '79.9', '80.0', '80.1', '87.9', '88.0', '88.1', '100']) {
      for (const netCases of ['9', '10', '11']) {
        const record = { ...baseline, role, persistency, netCases };
        assert.equal(calculate(record).eligible, reference(record).eligible);
      }
    }
  }
  for (const record of [
    { ...senior, generalNsc: '0' },
    { ...senior, generalNsc: '500000.00' },
    { ...senior, lifeAfyp: '1000000000.00', generalNsc: '1000000000.00' }
  ]) {
    const actual = calculate(record), expected = reference(record);
    for (const key of Object.keys(expected)) assert.equal(actual[key], expected[key], key);
  }
});

test('rounding is half-up per bonus and CSV total sums rounded bonuses', () => {
  const record = { ...baseline, role: 'Senior Manager and above', lifeAfyp: '250000.10', generalNsc: '0' };
  const half = calculate(record);
  assert.equal(half.rate, 15);
  assert.equal(half.bonusCents, 3750002);
  const csv = makeCSV([half, half]);
  assert.match(csv, /"75000\.04"/);
  assert.equal(half.bonusCents * 2, 7500004);
});

test('numeric inputs trim outside whitespace and reject malformed values', () => {
  const spaced = calculate({ ...baseline, netCases: ' 10 ', hpCases: '\t0 ', lifeAfyp: ' 80000.00 ',
    generalNsc: ' 20000.00 ', persistency: ' 88.0 ' });
  assert.equal(spaced.bonusCents, calculate(baseline).bonusCents);
  for (const value of ['', ' ', '-1', '1e5', '1,000', '12.345', '.5', '5.', 'abc', '１２３', '1000000000.01']) {
    assert.throws(() => parseCents(value), /Amount/);
    for (const key of ['lifeAfyp', 'generalNsc']) assert.throws(() => calculate({ ...baseline, [key]: value }), /Amount/);
  }
  for (const key of ['netCases', 'hpCases']) {
    for (const value of ['', ' ', '-1', '1e5', '1,000', '12.345', '.5', '5.', 'abc', '１２３']) {
      assert.throws(() => calculate({ ...baseline, [key]: value }), /whole number/);
    }
  }
  for (const value of ['', ' ', '-1', '1e5', '1,000', '12.345', '.5', '5.', 'abc', '１２３', '100.1']) {
    assert.throws(() => calculate({ ...baseline, persistency: value }), /Persistency/);
  }
});

test('CSV guards formulas and leading control characters', () => {
  for (const value of ['=1+1', '+1', '-1', '@x', '\tx', '\rx', '\nx']) {
    assert.equal(csvCell(value), `"'${value}"`);
  }
});

test('static tier table matches the configured rules', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const table = html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  const rows = [...table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) => {
    const cells = [...row.matchAll(/<td(?:\s[^>]*)?>([\s\S]*?)<\/td>/g)]
      .map(([, cell]) => cell.replace(/<[^>]*>/g, '').trim());
    return { thresholdCents: Math.round(Number(cells[0].match(/HK\$([\d,.]+)/)[1].replaceAll(',', '')) * 100),
      rate: Number(cells[1].match(/(\d+)%/)[1]) };
  });
  assert.deepEqual(rows, rules.tiers);
});
