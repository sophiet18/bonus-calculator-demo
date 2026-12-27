import { EMPHASIS, money, nscBreakdown } from './calculator.js';
import { rules } from './rules.js';
import { chineseMixedPrompt, chineseTimestamp, displayName, moneyZh, reportFontSample, z, zhPart, zhPrepared, zhRole, zhSummary } from './i18n.js';

export const WIDTH = 1080;
const MARGIN = 48;
const CONTENT = WIDTH - 2 * MARGIN;
const FONT = '"Noto Sans", "Noto Sans HK", system-ui, sans-serif';
const ELIGIBLE_REPLY = 'Please reply to your manager: are you going to make the run?';
const INELIGIBLE_REPLY = 'Please reply to your manager about closing the gap above.';

export function selectResults(results, selectedIds) {
  const selected = new Set(selectedIds);
  return results.filter(result => selected.has(result.id));
}

export function paginate(results) {
  const pages = [];
  for (let i = 0; i < results.length; i += 4) pages.push(results.slice(i, i + 4));
  return pages;
}

export function wrapText(context, text, maxWidth) {
  if (!context || typeof context.measureText !== 'function') {
    throw new TypeError('wrapText requires a canvas context with a measureText method.');
  }
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const character of word) {
      if (line && context.measureText(line + character).width > maxWidth) {
        lines.push(line);
        line = '';
      }
      line += character;
      if (context.measureText(line).width > maxWidth) throw new Error('Text cannot fit within the report width.');
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function wrapChinese(context, text, maxWidth) {
  if (!context || typeof context.measureText !== 'function') {
    throw new TypeError('wrapChinese requires a canvas context with a measureText method.');
  }
  const opening = /[（(「『【《〈]$/u;
  const closing = /^[，、：；。！？）)」』】》〉]/u;
  const result = [];
  for (const paragraph of String(text).split('\n')) {
    const tokens = paragraph.match(/(?:人壽產品業績\(AFYP\)|其他產品|合計淨銷售額\(NSC\)|NSC)\s+HK\$[\d,]+(?:\.\d+)?|HK\$[\d,]+(?:\.\d+)?|\([A-Za-z&]+\)|[A-Za-z][A-Za-z\d.%-]*(?:-\d+)?|\d[\d,.]*%?|\s+|./gu) || [];
    const memo = new Map();
    const solve = start => {
      while (start < tokens.length && /^\s+$/u.test(tokens[start])) start++;
      if (start === tokens.length) return { cost: 0, lines: [] };
      if (memo.has(start)) return memo.get(start);
      let best = null;
      let line = '';
      for (let end = start; end < tokens.length; end++) {
        line += tokens[end];
        const content = line.trimEnd();
        if (context.measureText(content).width > maxWidth) break;
        if (!content || opening.test(content)) continue;
        let next = end + 1;
        while (next < tokens.length && /^\s+$/u.test(tokens[next])) next++;
        if (next < tokens.length && closing.test(tokens[next])) continue;
        const tail = solve(next);
        if (!tail) continue;
        const width = context.measureText(content).width;
        const penalty = next === tokens.length ? (Array.from(content).length === 1 ? 1e9 : 0)
          : Math.pow(maxWidth - width, 2) + (/[，、：；。]$/u.test(content) ? 0 : maxWidth * 3);
        const candidate = { cost: penalty + tail.cost, lines: [content, ...tail.lines] };
        if (!best || candidate.cost < best.cost) best = candidate;
      }
      memo.set(start, best);
      return best;
    };
    const wrapped = solve(0);
    if (!wrapped) throw new Error('Text cannot fit within the report width.');
    result.push(...wrapped.lines);
  }
  return result;
}

export function watermarkText(page, part, totalParts, date = new Date(), locale = 'en') {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong', dateStyle: 'medium', timeStyle: 'short'
  }).format(date);
  const recipient = totalParts === 1 && page.length === 1
    ? (locale === 'zh-HK'
      ? `${zhPrepared(displayName(page[0], locale), page[0].id)} · ${chineseTimestamp(date)}`
      : `Prepared for ${page[0].name} (${page[0].id}) · ${time} HKT`)
    : (locale === 'zh-HK'
      ? `${chineseTimestamp(date)}${totalParts > 1 ? ` · ${zhPart(part, totalParts)}` : ''}`
      : `Prepared ${time} HKT${totalParts > 1 ? ` · Part ${part} of ${totalParts}` : ''}`);
  return [locale === 'zh-HK' ? z('watermark') : 'FICTIONAL DEMO · NOT FOR CIRCULATION', recipient];
}

function makeLayout(page, selected, part, totalParts, context, base, locale = 'en') {
  const commands = [];
  let y = 38;
  const addText = (text, size, weight = 400, x = MARGIN, width = CONTENT) => {
    context.font = `${weight} ${size}px ${FONT}`;
    const lines = locale === 'zh-HK' ? wrapChinese(context, text, width) : wrapText(context, text, width);
    const lineHeight = size * 1.25;
    for (const line of lines) {
      commands.push({ type: 'text', text: line, x, y, size, weight, width });
      y += lineHeight;
    }
  };
  const addGate = (gate, size, x, width) => {
    if (!gate.bold || locale === 'zh-HK') {
      addText(locale === 'zh-HK' ? gate.text.replace(' · ', '\n') : gate.text, size, 400, x, width);
      return;
    }
    const boldStart = gate.text.indexOf(gate.bold);
    let runs = [];
    const widthOf = (text, weight) => {
      context.font = `${weight} ${size}px ${FONT}`;
      return context.measureText(text).width;
    };
    const flush = () => {
      let offset = 0;
      for (const run of runs) {
        commands.push({ type: 'text', text: run.text, x: x + offset, y, size, weight: run.weight, width: width - offset });
        offset += widthOf(run.text, run.weight);
      }
      if (runs.length) y += size * 1.25;
      runs = [];
    };
    const words = [
      ...gate.text.slice(0, boldStart).match(/\S+/g).map(text => ({ text, weight: 400 })),
      { text: gate.bold, weight: 700 },
      ...(gate.text.slice(boldStart + gate.bold.length).match(/\S+/g) || []).map(text => ({ text, weight: 400 }))
    ];
    for (const word of words) {
      const { text, weight } = word;
      const addWord = () => {
        const prefix = runs.length ? ' ' : '';
        const last = runs.at(-1);
        if (last && last.weight === weight) last.text += prefix + text;
        else runs.push({ text: prefix + text, weight });
      };
      const previous = runs.map(run => ({ ...run }));
      addWord();
      if (runs.reduce((sum, run) => sum + widthOf(run.text, run.weight), 0) > width) {
        runs = previous;
        flush();
        addWord();
      }
    }
    flush();
  };
  const single = selected.length === 1;
  addText(locale === 'zh-HK' ? z('reportTitle') : 'Example Office Services — Year-End Bonus Summary', base * 1.3, 700);
  addText(locale === 'zh-HK' ? z('fictitious') : 'FICTIONAL DEMONSTRATION DATA', base * 0.8);
  addText(locale === 'zh-HK' ? `${z('period')} · HKD · ${rules.version}` : `${rules.period} · HKD · ${rules.version}`, base * 0.8);
  if (!single) {
    const eligible = selected.filter(result => result.eligible).length;
    const total = selected.reduce((sum, result) => sum + result.bonusCents, 0);
    addText(locale === 'zh-HK' ? zhSummary(selected.length, eligible, total) : `${selected.length} agents | ${eligible} eligible | Total ${money(total)}`, base, 700);
  }
  if (totalParts > 1) addText(locale === 'zh-HK' ? zhPart(part, totalParts) : `Part ${part} of ${totalParts}`, base * 0.9, 700);
  y += base * 0.4;
  for (const result of page) {
    const top = y;
    const box = { type: 'card', x: MARGIN - 12, y: top, width: CONTENT + 24, height: 0, eligible: result.eligible };
    commands.push(box);
    y += base * 0.35;
    const x = MARGIN + 12;
    const w = CONTENT - 24;
    addText(`${displayName(result, locale)} · ${result.id}`, base * (single ? 1.3 : 1), 700, x, w);
    addText(locale === 'zh-HK'
      ? `${z('role')}：${zhRole(result.role)}`
      : `Role: ${result.role}`, base * 0.9, 400, x, w);
    if (single) {
      addText(locale === 'zh-HK' ? (result.eligible ? z('eligible') : z('ineligible')) : (result.eligible ? 'Eligible' : 'Not eligible'), base * 1.3, 700, x, w);
      addText(`${locale === 'zh-HK' ? z('bonus') : 'Bonus'} ${locale === 'zh-HK' ? moneyZh(result.bonusCents) : money(result.bonusCents)}`, base * 1.3, 700, x, w);
    } else {
      const status = locale === 'zh-HK' ? (result.eligible ? z('eligible') : z('ineligible')) : (result.eligible ? 'Eligible' : 'Not eligible');
      const bonus = locale === 'zh-HK' ? z('bonus') : 'Bonus';
      const bonusAmount = locale === 'zh-HK' ? moneyZh(result.bonusCents) : money(result.bonusCents);
      addText(`${status} · ${bonus} ${bonusAmount}`, base, 700, x, w);
    }
    addText(`${locale === 'zh-HK' ? z('totalNsc') : 'NSC (total)'} ${locale === 'zh-HK' ? moneyZh(result.combinedNscCents) : money(result.combinedNscCents)} · ${locale === 'zh-HK' ? z('rate') : 'Rate'} ${result.rate}%`, base, 400, x, w);
    addText(nscBreakdown(result, locale), base * 0.9, 400, x, w);
    for (const gate of result.gateLines) {
      addGate(gate, base * 0.9, x, w);
    }
    y += base * 0.6;
    for (const [index, message] of result.messageParts.entries()) {
      if (message === EMPHASIS || message === z('emphasis')) {
        y += base * 0.6;
        addText(message, base * 1.15, 700, x, w);
      } else {
        addText(message, base * 0.9, 400, x, w);
      }
    }
    y += base * 0.35;
    box.height = y - top;
    y += base * 0.35;
  }
  const replyBox = { type: 'reply', x: MARGIN - 4, y, width: CONTENT + 8, height: 0 };
  commands.push(replyBox);
  y += base * 0.4;
  const reply = selected.length > 1
    ? (locale === 'zh-HK' ? chineseMixedPrompt() : 'Review each person’s result and next-step guidance in this report.')
    : (locale === 'zh-HK'
      ? (page[0].eligible ? z('replyEligible') : z('replyIneligible'))
      : (page[0].eligible ? ELIGIBLE_REPLY : INELIGIBLE_REPLY));
  addText(reply, base, 700, MARGIN + 12, CONTENT - 24);
  y += base * 0.4;
  replyBox.height = y - replyBox.y;
  y += base * 0.6;
  addText(locale === 'zh-HK' ? z('footer') : 'Bonus, Explained. · © 2026 Sophie Tai', base * 0.8);
  addText(locale === 'zh-HK' ? z('rights') : 'Prototype · All rights reserved.', base * 0.8);
  return { width: WIDTH, height: Math.ceil(y + 28), base, commands, replyBox };
}

export function layoutPage(page, selected, part, totalParts, context, locale = 'en') {
  if (!page.length || !selected.length) throw new Error('A report requires at least one selected agent.');
  const target = selected.length === 1 ? 1350 : selected.length === 2 ? 1620 : Infinity;
  const maximum = selected.length >= 3 ? 26 : 44;
  let layout;
  for (let base = maximum; base >= 24; base--) {
    layout = makeLayout(page, selected, part, totalParts, context, base, locale);
    if (layout.height <= target) return layout;
  }
  return layout;
}

function drawWatermark(context, layout, lines) {
  context.save();
  context.globalAlpha = 0.11;
  context.fillStyle = '#6B5547';
  const size = layout.base * 0.9;
  context.font = `700 ${size}px ${FONT}`;
  const stepX = Math.max(650, ...lines.map(line => context.measureText(line).width + 100));
  context.translate(layout.width / 2, layout.height / 2);
  context.rotate(-Math.PI / 6);
  const extent = Math.ceil(Math.hypot(layout.width, layout.height));
  for (let y = -extent; y <= extent; y += 340) {
    for (let x = -extent; x <= extent; x += stepX) {
      lines.forEach((line, index) => context.fillText(line, x, y + index * size * 1.3));
    }
  }
  context.restore();
}

export async function buildJpg(page, selected, part, totalParts, date = new Date(), locale = 'en') {
  if (!document.fonts) throw new Error('Report fonts are unavailable.');
  const sample = reportFontSample + page.map(result =>
    `${displayName(result, locale)}${result.gateLines.map(line => line.text).join('')}${result.messageParts.join('')}`).join('');
  try {
    const loaded = await Promise.all(['Noto Sans', 'Noto Sans HK'].flatMap(family =>
      [400, 700].map(weight => document.fonts.load(`${weight} 24px "${family}"`, sample))));
    if (loaded.some(faces => !faces.length || faces.some(face => face.status !== 'loaded'))) throw new Error('font unavailable');
  } catch {
    throw new Error('Unable to load report fonts. Check your connection and retry.');
  }
  const canvas = document.createElement('canvas');
  const measure = canvas.getContext('2d');
  if (!measure) throw new Error('Canvas text measurement is unavailable.');
  const layout = layoutPage(page, selected, part, totalParts, measure, locale);
  canvas.width = layout.width * 2;
  canvas.height = layout.height * 2;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas rendering is unavailable.');
  context.scale(2, 2);
  context.textBaseline = 'top';
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, layout.width, layout.height);
  for (const command of layout.commands) {
    if (command.type === 'text') {
      context.font = `${command.weight} ${command.size}px ${FONT}`;
      context.fillStyle = '#3B2A20';
      context.fillText(command.text, command.x, command.y);
    } else if (command.type === 'card') {
      context.fillStyle = command.eligible ? '#FFF8F0' : '#FCE8E4';
      context.fillRect(command.x, command.y, command.width, command.height);
      context.fillStyle = command.eligible ? '#1F6B3A' : '#B3261E';
      context.fillRect(command.x, command.y, 6, command.height);
    } else {
      context.fillStyle = '#F7E7DC';
      context.fillRect(command.x, command.y, command.width, command.height);
      context.strokeStyle = '#B4472A';
      context.lineWidth = 2;
      context.strokeRect(command.x, command.y, command.width, command.height);
    }
  }
  drawWatermark(context, layout, watermarkText(page, part, totalParts, date, locale));
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The browser could not encode the JPG report.')), 'image/jpeg', 0.92);
  });
}

export function reportFilename(page, selectedCount, part, totalParts) {
  if (selectedCount === 1) {
    const safe = value => String(value).trim().replace(/[^a-z0-9-]+/gi, '-').replace(/^-+|-+$/g, '');
    return `fictional-bonus-${safe(page[0].id)}-${safe(page[0].name)}-year-end-2026.jpg`;
  }
  return `fictional-bonus-team-year-end-2026-part-${part}-of-${totalParts}.jpg`;
}
