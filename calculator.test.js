import test from 'node:test';
import assert from 'node:assert/strict';
import { samples, rules } from './rules.js';
import { calculate, parseCents, makeCSV, csvCell, money } from './calculator.js';

const agent = overrides => ({
  id: 'EX-TEST',
  name: 'Avery',
  role: 'Agent',
  netCases: '10',
  hpCases: '0',
  lifeAfyp: '80000.00',
  generalNsc: '20000.00',
  persistency: '88.0',
  ...overrides
});
test('fictional sample bonuses, eligible count, and total', () => {
  const results = samples.map(calculate);
  assert.deepEqual(results.map(result => result.bonusCents), [
    3750000, 1800000, 1080000, 0, 0, 8190000, 0, 19600000
  ]);
  assert.match(results[0].gates[2].label, /Life route/);
  assert.match(results[1].gates[2].label, /Health route/);
  assert.match(results[2].gates[2].label, /Balanced route/);
  assert.equal(results.reduce((sum, result) => sum + result.bonusCents, 0), 34420000);
  assert.equal(results.filter(result => result.eligible).length, 5);
});

test('agent persistency gate passes at 88.0 and fails at 87.9', () => {
  assert.equal(calculate(agent({ persistency: '88.0' })).eligible, true);
  const below = calculate(agent({ persistency: '87.9' }));
  assert.equal(below.eligible, false);
  assert.match(below.gateLines[1].text, /0\.1 more points needed/);
});

test('agent net-case gate passes at 10 and fails at 9', () => {
  assert.equal(calculate(agent({ netCases: '10' })).eligible, true);
  const below = calculate(agent({ netCases: '9' }));
  assert.equal(below.eligible, false);
  assert.match(below.gateLines[1].text, /1 more needed/);
});

test('Life route passes at HK$80,000 and fails one cent below', () => {
  assert.equal(calculate(agent({ lifeAfyp: '80000.00' })).gates[2].status, 'met');
  assert.equal(calculate(agent({ lifeAfyp: '79999.99' })).gates[2].status, 'not met');
});

test('Health route passes at 8 H&P cases and fails at 7', () => {
  assert.equal(calculate(agent({ lifeAfyp: '0.00', hpCases: '8' })).gates[2].status, 'met');
  assert.equal(calculate(agent({ lifeAfyp: '0.00', hpCases: '7' })).gates[2].status, 'not met');
});

test('Balanced route needs at least HK$40,000 AFYP and 4 H&P cases', () => {
  assert.equal(calculate(agent({ lifeAfyp: '40000.00', hpCases: '4' })).gates[2].status, 'met');
  assert.equal(calculate(agent({ lifeAfyp: '39999.99', hpCases: '4' })).gates[2].status, 'not met');
  assert.equal(calculate(agent({ lifeAfyp: '40000.00', hpCases: '3' })).gates[2].status, 'not met');
});

test('senior roles need 80 persistency and waive case and product gates', () => {
  const senior = overrides => calculate(agent({
    role: 'Senior Manager and above',
    netCases: '0',
    hpCases: '0',
    lifeAfyp: '0.00',
    persistency: '80.0',
    ...overrides
  }));
  const passing = senior({});
  assert.equal(passing.eligible, true);
  assert.deepEqual(passing.gates.map(gate => gate.status), ['met', 'waived', 'waived']);
  assert.equal(senior({ persistency: '79.9' }).eligible, false);
  assert.equal(senior({ netCases: '999', hpCases: '999', lifeAfyp: '0.00' }).eligible, true);
});

test('every combined NSC tier boundary selects its all-credit rate', () => {
  const boundaries = [
    [99999.99, 0], [100000, 8], [149999.99, 8], [150000, 10],
    [199999.99, 10], [200000, 12], [249999.99, 12], [250000, 15],
    [299999.99, 15], [300000, 18], [349999.99, 18], [350000, 21],
    [399999.99, 21], [400000, 24], [499999.99, 24], [500000, 28],
    [750000, 28]
  ];
  for (const [combined, expectedRate] of boundaries) {
    const result = calculate(agent({ lifeAfyp: combined.toFixed(2), generalNsc: '0.00' }));
    assert.equal(result.rate, expectedRate, `rate at combined NSC ${combined}`);
  }
  assert.equal(rules.tiers.at(-1).rate, 28);
});

test('Taylor has next-rate guidance and Quinn is at the top rate', () => {
  const taylor = calculate(samples[5]);
  assert.match(taylor.message, /HK\$10,000\.00 NSC away from 24%/);
  assert.match(taylor.message, /\+HK\$14,100\.00/);
  const quinn = calculate(samples[7]);
  assert.equal(quinn.nextRate, '');
  assert.equal(quinn.nscToNextRateCents, '');
  assert.equal(quinn.message, 'You have reached the top rate of 28% (HK$196,000.00).');
});

test('ineligible messages explain Morgan and Riley shortfalls', () => {
  const morgan = calculate(samples[3]);
  assert.match(morgan.gateLines[1].text, /2 more needed/);
  assert.match(morgan.message, /Once eligible, HK\$300,000\.00 NSC would pay 18% \(HK\$54,000\.00\)/);
  const riley = calculate(samples[4]);
  assert.match(riley.gateLines[1].text, /0\.5 more points needed/);
  assert.match(riley.message, /HK\$310,000\.00 NSC would pay 18%/);
});

test('message parts preserve the original joined explanations', () => {
  const avery = calculate(samples[0]);
  assert.deepEqual(avery.messageParts, [
    'You already have 15% (HK$37,500.00).',
    'You are HK$50,000.00 NSC away from 18%, which would lift your bonus to at least HK$54,000.00 (+HK$16,500.00).',
    'Settle here, or make the run.'
  ]);
  const quinn = calculate(samples[7]);
  assert.deepEqual(quinn.messageParts, ['You have reached the top rate of 28% (HK$196,000.00).']);
  const morgan = calculate(samples[3]);
  assert.deepEqual(morgan.messageParts, [
    'Once eligible, HK$300,000.00 NSC would pay 18% (HK$54,000.00).'
  ]);
  const riley = calculate(samples[4]);
  assert.deepEqual(riley.messageParts, [
    'Once eligible, HK$310,000.00 NSC would pay 18% (HK$55,800.00).'
  ]);
  for (const result of [avery, quinn, morgan]) assert.equal(result.message, result.messageParts.join(' '));
});

test('compact gates describe routes, senior exceptions and unmet shortfalls', () => {
  for (const [index, route] of [[0, 'Life'], [1, 'Health'], [2, 'Balanced']]) {
    const [line] = calculate(samples[index]).gateLines;
    assert.equal(line.text, `All entry gates met · Qualified through the ${route} route`);
    assert.equal(line.bold, `${route} route`);
  }
  const multiple = calculate(agent({ hpCases: '8' }));
  assert.deepEqual(multiple.gateLines, [{
    text: 'All entry gates met · Qualified through the Life route (also met: Health route, Balanced route)',
    bold: 'Life route'
  }]);
  assert.deepEqual(calculate(samples[5]).gateLines.map(line => line.text), [
    'Entry gates met · Senior role: only persistency of 80% or more required'
  ]);
  const morgan = calculate(samples[3]);
  assert.deepEqual(morgan.gateLines.map(line => line.text), [
    'Met: persistency, product route (Life route)',
    'Not met: Net cases at least 10 (2 more needed)'
  ]);
  const riley = calculate(samples[4]);
  assert.deepEqual(riley.gateLines.map(line => line.text), [
    'Met: net cases, product route (Balanced route)',
    'Not met: Persistency at least 88% (0.5 more points needed)'
  ]);
  const none = calculate(agent({ persistency: '80', netCases: '0', hpCases: '0', lifeAfyp: '0' }));
  assert.equal(none.gateLines.length, 3);
  assert.ok(none.gateLines.every(line => line.text.startsWith('Not met:')));
  assert.match(none.gateLines[2].text, /close any one: Life route:/);
  const csv = makeCSV([morgan]);
  assert.ok(csv.includes(`${morgan.gateLines.map(line => line.text).join('; ')}; ${morgan.message}`));
});

test('rounds a half-cent up to a whole cent', () => {
  const result = calculate(agent({ lifeAfyp: '250000.10', generalNsc: '0.00' }));
  assert.equal(result.rate, 15);
  assert.equal(result.bonusCents, 3750002);
});

test('money parsing rejects malformed values and enforces the cap', () => {
  assert.equal(parseCents('0.01'), 1);
  assert.equal(parseCents('1000000000.00'), 100000000000);
  for (const value of ['', ' ', '-1', '+1', '1.234', '1,000', '1e6', 'NaN', 'Infinity', '1000000000.01']) {
    assert.throws(() => parseCents(value), undefined, `reject amount ${JSON.stringify(value)}`);
  }
  for (const value of ['', '-1', '1.5', '1e2', 'NaN']) {
    assert.throws(() => calculate(agent({ netCases: value })), undefined, `reject net cases ${JSON.stringify(value)}`);
  }
  for (const value of ['', '-1', '100.1', '90.01', 'NaN', '1e2']) {
    assert.throws(() => calculate(agent({ persistency: value })), undefined, `reject persistency ${JSON.stringify(value)}`);
  }
  assert.throws(() => calculate(agent({ role: 'Team Lead' })), /Role must be Agent or Senior Manager and above/);
});

test('CSV has BOM, CRLF, quoted cells, formula guard, expected total, and fictional columns', () => {
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell('=1+1'), '"\'=1+1"');
  assert.equal(csvCell('\t=1+1'), '"\'\t=1+1"');
  const results = samples.map(calculate);
  results[0].name = '=HYPERLINK("https://example.invalid","Avery")';
  const csv = makeCSV(results);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('\r\n'));
  assert.ok(csv.includes('"Fictional marker"'));
  assert.ok(csv.includes('"Life AFYP (HKD)","General NSC (HKD)","NSC (total) (HKD)"'));
  assert.ok(csv.includes('"210000.00","40000.00","250000.00"'));
  assert.ok(csv.includes('"Persistency (%)"'));
  assert.ok(csv.includes('"\'=HYPERLINK(""https://example.invalid"",""Avery"")"'));
  assert.ok(csv.includes('"344200.00"'));
  assert.ok(csv.includes('"demo-3.0"'));
  assert.equal(money(34420000), 'HK$344,200.00');
});

test('Traditional Chinese locale uses approved names and message wording', () => {
  const avery = calculate(samples[0], 'zh-HK');
  assert.deepEqual(avery.messageParts, [
    '您已經達成15%(預計花紅HK$37,500)',
    '您尚欠NSC HK$50,000合資格取得18%花紅比率，這將令您的花紅最少增加HK$16,500，至少達HK$54,000',
    '就此為止，還是繼續努力爭取？'
  ]);
  assert.deepEqual(calculate(samples[7], 'zh-HK').messageParts, ['您已達成最高花紅比率']);
  const riley = calculate(samples[4], 'zh-HK');
  assert.match(riley.message, /您的NSC HK\$310,000/);
  const csv = makeCSV([avery], 'zh-HK');
  assert.ok(csv.includes('"虛構示範數據"'));
  assert.ok(csv.includes('"合計淨銷售額(NSC) (HKD)"'));
  assert.ok(csv.includes('"陳朗晴"'));
});
