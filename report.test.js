import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from './calculator.js';
import { samples } from './rules.js';
import { buildJpg, layoutPage, paginate, reportFilename, selectResults, watermarkText, wrapChinese, wrapText } from './report.js';

const results = samples.map(calculate);
const measure = {
  font: '',
  measureText(text) {
    const size = Number(this.font.match(/([\d.]+)px/)?.[1] || 24);
    return { width: text.length * size * 0.5 };
  }
};

test('single and team reports show NSC total and its product breakdown', () => {
  for (const selected of [[results[0]], results.slice(0, 4)]) {
    const layout = layoutPage(selected, selected, 1, 1, measure);
    const text = layout.commands.filter(item => item.type === 'text').map(item => item.text).join(' ');
    assert.match(text, /NSC \(total\) HK\$250,000\.00/);
    assert.match(text, /Life products \(AFYP\) HK\$210,000\.00 \+ Other products HK\$40,000\.00/);
    assert.doesNotMatch(text, /Combined NSC/);
  }
});

test('Traditional Chinese layout uses approved report labels and names', () => {
  const selected = [calculate(samples[0], 'zh-HK')];
  const layout = layoutPage(selected, selected, 1, 1, measure, 'zh-HK');
  const text = layout.commands.filter(item => item.type === 'text').map(item => item.text).join(' ');
  assert.match(text, /示例辦公服務 — 年終花紅摘要/);
  assert.match(text, /虛構示範數據/);
  assert.match(text, /陳朗晴 · EX-001/);
  assert.match(text, /合計淨銷售額\(NSC\) HK\$250,000/);
  assert.match(text, /合資格取得年終花紅/);
  assert.match(text, /請回覆上線經理會否繼續努力爭取年終花紅？/);
  assert.doesNotMatch(text, /Combined NSC/);
});

test('Chinese report layouts keep text inside the cards and include the watermark', () => {
  const chinese = samples.map(sample => calculate(sample, 'zh-HK'));
  const realisticMeasure = {
    font: '',
    measureText(text) {
      const size = Number(this.font.match(/([\d.]+)px/)?.[1] || 24);
      return { width: [...text].reduce((sum, char) => sum + (char.codePointAt(0) > 0x2fff ? size : size * 0.55), 0) };
    }
  };
  for (const selected of [[chinese[0]], [chinese[3]], [chinese[0], chinese[1], chinese[3], chinese[5]]]) {
    const layout = layoutPage(selected, selected, 1, 1, realisticMeasure, 'zh-HK');
    const texts = layout.commands.filter(command => command.type === 'text');
    for (const [index, command] of texts.entries()) {
      realisticMeasure.font = `${command.weight} ${command.size}px system-ui, sans-serif`;
      assert.ok(realisticMeasure.measureText(command.text).width <= command.width, command.text);
      if (index) {
        const previous = texts[index - 1];
        assert.ok(command.y + 0.001 >= previous.y + previous.size * 1.25, command.text);
      }
    }
    assert.equal(texts[0].weight, 700);
    assert.match(watermarkText(selected, 1, 1, new Date('2026-12-27T03:55:00Z'), 'zh-HK')[0], /虛構示範 · 不可流傳/);
  }
});

test('selection filters agents and single reports omit other agents and totals', () => {
  const selected = selectResults(results, ['EX-004']);
  assert.deepEqual(selected.map(item => item.id), ['EX-004']);
  const layout = layoutPage(selected, selected, 1, 1, measure);
  const text = layout.commands.filter(item => item.type === 'text').map(item => item.text).join(' ');
  assert.match(text, /Morgan/);
  assert.match(text, /Not eligible/);
  assert.doesNotMatch(text, /Total|Avery|Jordan|Casey|Riley|Taylor|Sam|Quinn/);
  assert.match(text, /Please reply to your manager about closing the gap above/);
  assert.equal(reportFilename(selected, 1, 1, 1), 'fictional-bonus-EX-004-Morgan-year-end-2026.jpg');
});

test('pagination limits each page to four and names multi-agent parts', () => {
  for (const [count, expected] of [[1, 1], [4, 1], [5, 2], [8, 2]]) {
    const pages = paginate(results.slice(0, count));
    assert.equal(pages.length, expected);
    assert.ok(pages.every(page => page.length <= 4));
  }
  assert.equal(reportFilename(results.slice(0, 4), 8, 1, 2), 'fictional-bonus-team-year-end-2026-part-1-of-2.jpg');
  const selected = selectResults(results, ['EX-001', 'EX-004', 'EX-006', 'EX-007', 'EX-008']);
  const layout = layoutPage(paginate(selected)[1], selected, 2, 2, measure);
  const text = layout.commands.filter(item => item.type === 'text').map(item => item.text).join(' ');
  assert.match(text, /5 agents \| 3 eligible \| Total HK\$315,400\.00/);
  assert.match(text, /Quinn/);
  assert.doesNotMatch(text, /Jordan|Casey|Riley/);
});

test('fonts fit targets, wrap within bounds and footer follows reply box', () => {
  assert.throws(() => wrapText(null, 'text', 100), /canvas context with a measureText method/);
  assert.throws(() => wrapText('text', 100), /canvas context with a measureText method/);
  const single = layoutPage(results.slice(0, 1), results.slice(0, 1), 1, 1, measure);
  const four = layoutPage(results.slice(0, 4), results.slice(0, 4), 1, 1, measure);
  assert.ok(single.base > four.base);
  for (const count of [1, 2, 3, 4, 5, 8]) {
    const selected = results.slice(0, count);
    for (const [index, page] of paginate(selected).entries()) {
      const layout = layoutPage(page, selected, index + 1, paginate(selected).length, measure);
      assert.ok(layout.base >= 24 && layout.base <= 44);
      if (count === 1) assert.ok(layout.height <= 1350);
      if (count === 2) assert.ok(layout.height <= 1620);
      const texts = layout.commands.filter(item => item.type === 'text');
      for (const line of texts) {
        measure.font = `${line.weight} ${line.size}px system-ui, sans-serif`;
        assert.ok(measure.measureText(line.text).width <= line.width, line.text);
      }
      const footer = texts.find(item => item.text.startsWith('Bonus, Explained.'));
      assert.ok(footer.y > layout.replyBox.y + layout.replyBox.height);
      assert.ok(texts.at(-1).y > layout.replyBox.y + layout.replyBox.height);
      assert.ok(texts.at(-1).y + texts.at(-1).size * 1.25 <= layout.height);
    }
  }
  assert.deepEqual(wrapText(measure, 'supercalifragilistic', 100).join(''), 'supercalifragilistic');
});

test('watermarks distinguish single recipient from all multi-agent parts', () => {
  const date = new Date('2026-12-27T03:55:00Z');
  const single = watermarkText(results.slice(0, 1), 1, 1, date).join(' ');
  assert.match(single, /Prepared for Avery \(EX-001\)/);
  assert.match(single, /11:55 HKT/);
  for (const [index, page] of paginate(results).entries()) {
    const text = watermarkText(page, index + 1, 2, date).join(' ');
    assert.match(text, /FICTIONAL DEMO · NOT FOR CIRCULATION/);
    assert.match(text, new RegExp(`Part ${index + 1} of 2`));
    for (const result of results) assert.ok(!text.includes(result.name));
  }
});

test('Chinese watermark date uses Chinese year, month, day, and Hong Kong time', () => {
  const date = new Date('2026-12-27T05:39:00Z');
  assert.match(watermarkText([calculate(samples[0], 'zh-HK')], 1, 1, date, 'zh-HK')[1],
    /為 陳朗晴 \(EX-001\) 準備 · 準備時間 2026年12月27日 13:39 香港時間/);
  assert.match(watermarkText([calculate(samples[0], 'zh-HK')], 1, 2, date, 'zh-HK')[1],
    /準備時間 2026年12月27日 13:39 香港時間 · 第 1 部分，共 2 部分/);
});

test('two-agent Chinese JPG encodes with neutral prompt and Chinese watermark', async () => {
  const selected = [calculate(samples[0], 'zh-HK'), calculate(samples[3], 'zh-HK')];
  const drawn = [];
  const context = {
    ...measure,
    scale() {}, fillRect() {}, strokeRect() {}, save() {}, restore() {}, translate() {}, rotate() {},
    fillText(text) { drawn.push(text); }
  };
  const previousDocument = globalThis.document;
  globalThis.document = {
    fonts: { load: async () => [{ status: 'loaded' }] },
    createElement() {
      return {
        getContext: () => context,
        toBlob(callback, type) { callback(new Blob(['report'], { type })); }
      };
    }
  };
  try {
    const blob = await buildJpg(selected, selected, 1, 1, new Date('2026-12-27T05:39:00Z'), 'zh-HK');
    assert.equal(blob.type, 'image/jpeg');
    assert.ok(drawn.some(text => text === '請查看報告中每位代理人的個人結果及下一步建議。'));
    assert.ok(drawn.some(text => text.startsWith('準備時間 2026年12月27日 13:39 香港時間')));
    assert.ok(drawn.some(text => text === '虛構示範 · 不可流傳'));
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('multi-agent reports use a neutral prompt for mixed eligibility in both languages', () => {
  const eligible = calculate(samples[0], 'zh-HK');
  const ineligible = calculate(samples[3], 'zh-HK');
  for (const locale of ['en', 'zh-HK']) {
    const selected = [calculate(samples[0], locale), calculate(samples[3], locale)];
    const layout = layoutPage(selected, selected, 1, 1, measure, locale);
    const text = layout.commands.filter(command => command.type === 'text').map(command => command.text).join(' ');
    assert.match(text, locale === 'zh-HK'
      ? /請查看報告中每位代理人的個人結果及下一步建議。/
      : /Review each person’s result and next-step guidance in this report\./);
    assert.doesNotMatch(text, locale === 'zh-HK'
      ? /請回覆上線經理會否補足上述差距/
      : /Please reply to your manager about closing the gap/);
    assert.ok(eligible.eligible && !ineligible.eligible);
  }
  const singleEligible = layoutPage([calculate(samples[0], 'zh-HK')], [calculate(samples[0], 'zh-HK')], 1, 1, measure, 'zh-HK');
  const singleIneligible = layoutPage([calculate(samples[3], 'zh-HK')], [calculate(samples[3], 'zh-HK')], 1, 1, measure, 'zh-HK');
  assert.ok(singleEligible.commands.some(c => c.type === 'text' && c.text.includes('請回覆上線經理會否繼續努力爭取年終花紅')));
  assert.ok(singleIneligible.commands.some(c => c.type === 'text' && c.text.includes('請回覆上線經理會否補足上述差距')));
});

test('layout keeps message parts distinct and emphasizes the final line', () => {
  const selected = [results[0]];
  const layout = layoutPage(selected, selected, 1, 1, measure);
  const texts = layout.commands.filter(command => command.type === 'text');
  const first = texts.find(command => command.text.startsWith('You already have'));
  const second = texts.find(command => command.text.startsWith('You are'));
  const emphasis = texts.find(command => command.text === 'Settle here, or make the run.');
  assert.ok(first && second && emphasis);
  assert.ok(second.y >= first.y + first.size * 1.25);
  assert.ok(emphasis.y > second.y);
  assert.equal(emphasis.weight, 700);
  assert.equal(emphasis.size, layout.base * 1.15);
  const emphasisIndex = texts.indexOf(emphasis);
  const preceding = texts[emphasisIndex - 1];
  assert.ok(emphasis.y - (preceding.y + preceding.size * 1.25) >= layout.base * 0.59);
  const card = layout.commands.find(command => command.type === 'card');
  assert.ok(Math.abs((card.y + card.height) - (emphasis.y + emphasis.size * 1.25) - layout.base * 0.35) < 0.01);
  assert.ok(second.y - (first.y + first.size * 1.25) < emphasis.y - (preceding.y + preceding.size * 1.25));
  const bold = texts.find(command => command.text.trim() === 'Life route');
  assert.equal(bold.weight, 700);
  assert.ok(texts.some(command => command.text === 'FICTIONAL DEMONSTRATION DATA'));
  assert.ok(texts.some(command => command.text === 'Year-end 2026 · HKD · demo-3.0'));
  assert.ok(texts.some(command => command.text === 'Bonus, Explained. · © 2026 Sophie Tai'));
  assert.ok(texts.some(command => command.text === 'Prototype · All rights reserved.'));
  const ineligibleLayout = layoutPage([results[4]], [results[4]], 1, 1, measure);
  const ineligibleText = ineligibleLayout.commands.filter(command => command.type === 'text').map(command => command.text).join(' ');
  assert.doesNotMatch(ineligibleText, /Not yet eligible\. To qualify:/);
  assert.match(ineligibleText, /Once eligible, HK\$310,000\.00 NSC would pay 18% \(HK\$55,800\.00\)/);
  assert.match(ineligibleText, /Please reply to your manager about closing the gap above\./);
  assert.doesNotMatch(ineligibleText, /Please reply to your manager: are you going to make the run/);
  assert.match(texts.map(command => command.text).join(' '), /Please reply to your manager: are you going to make the run/);
  const multiRoute = calculate({ ...samples[0], hpCases: '8' });
  const routeLayout = layoutPage([multiRoute], [multiRoute], 1, 1, measure);
  const routeText = routeLayout.commands.filter(command => command.type === 'text');
  assert.ok(routeText.some(command => command.weight === 700 && command.text.trim() === 'Life route'));
  assert.ok(routeText.some(command => command.weight === 400 && command.text.includes('(also met:')));
});

test('Chinese wrapping keeps currency runs and punctuation together', () => {
  const context = { measureText: text => ({ width: [...text].length }) };
  for (const width of [23, 25, 30, 35]) {
    const text = '您尚欠NSC HK$50,000，合資格取得15%花紅比率。人壽產品業績(AFYP) HK$40,000，繼續努力爭取。請回覆上線經理會否繼續努力。';
    const lines = wrapChinese(context, text, width);
    assert.ok(lines.every(line => [...line].length <= width));
    assert.ok(lines.every(line => !/^[，、：；。！？）)」』】]/u.test(line)));
    assert.ok(lines.every(line => !/[（(「『【]$/u.test(line)));
    assert.ok([...lines.at(-1)].length > 1);
    assert.equal(lines.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
    assert.ok(lines.some(line => line.includes('NSC HK$50,000')));
    assert.ok(lines.some(line => line.includes('HK$40,000')));
    assert.ok(lines.some(line => line.includes('(AFYP)')));
  }
});

test('English and Chinese report messages have a smaller normal gap than the emphasis gap', () => {
  for (const locale of ['en', 'zh-HK']) {
    const result = calculate(samples[0], locale);
    const layout = layoutPage([result], [result], 1, 1, measure, locale);
    const texts = layout.commands.filter(command => command.type === 'text');
    const first = texts.find(command => command.text.startsWith(locale === 'en' ? 'You already' : '您已經'));
    const second = texts.find(command => command.text.startsWith(locale === 'en' ? 'You are' : '您尚欠'));
    const emphasis = texts.find(command => command.text === (locale === 'en' ? 'Settle here, or make the run.' : '就此為止，還是繼續努力爭取？'));
    assert.ok(first && second && emphasis);
    const beforeEmphasis = texts[texts.indexOf(emphasis) - 1];
    const normalGap = second.y - (first.y + first.size * 1.25);
    const emphasisGap = emphasis.y - (beforeEmphasis.y + beforeEmphasis.size * 1.25);
    assert.ok(normalGap < emphasisGap);
  }
});

test('each JPG is encoded with a tiled watermark after report content', async () => {
  const previousDocument = globalThis.document;
  const texts = [];
  const context = {
    ...measure,
    scale() {}, fillRect() {}, strokeRect() {}, save() {}, restore() {}, translate() {}, rotate() {},
    fillText(text) { texts.push(text); }
  };
  globalThis.document = {
    fonts: { load: async () => [{ status: 'loaded' }] },
    createElement() {
      return {
        getContext: () => context,
        toBlob(callback, type, quality) {
          assert.equal(type, 'image/jpeg');
          assert.equal(quality, 0.92);
          callback(new Blob(['report'], { type }));
        }
      };
    }
  };
  try {
    for (const [index, page] of paginate(results).entries()) {
      texts.length = 0;
      const blob = await buildJpg(page, results, index + 1, 2);
      assert.equal(blob.type, 'image/jpeg');
      const footer = texts.findIndex(text => text.startsWith('Bonus, Explained.'));
      const watermark = texts.findIndex(text => text.includes('FICTIONAL DEMO · NOT FOR CIRCULATION'));
      assert.ok(footer >= 0 && watermark > footer);
      assert.ok(texts.filter(text => text.includes('FICTIONAL DEMO · NOT FOR CIRCULATION')).length > 1);
      assert.ok(texts.some(text => text.includes(`Part ${index + 1} of 2`) && text.startsWith('Prepared')));
    }
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('JPG export rejects unavailable fonts before creating a canvas', async () => {
  const previousDocument = globalThis.document;
  globalThis.document = {
    fonts: { load: async () => [] },
    createElement() { throw new Error('Canvas should not be created'); }
  };
  try {
    await assert.rejects(buildJpg([results[0]], [results[0]], 1, 1), /Unable to load report fonts/);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
