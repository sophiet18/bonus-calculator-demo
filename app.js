import { samples, rules } from './rules.js';
import { calculate, makeCSV, money } from './calculator.js';

const $ = id => document.getElementById(id);
let results = null;
let exportInProgress = false;

const fields = [
  { key: 'role', label: 'Role', type: 'select', options: ['Agent', 'Senior Manager and above'] },
  { key: 'netCases', label: 'Net cases', inputMode: 'numeric', hint: 'Whole number' },
  { key: 'hpCases', label: 'H&P cases', inputMode: 'numeric', hint: 'Whole number' },
  { key: 'lifeAfyp', label: 'Life AFYP (HKD)', inputMode: 'decimal', hint: 'Up to 2 decimal places' },
  { key: 'generalNsc', label: 'General NSC (HKD)', inputMode: 'decimal', hint: 'Up to 2 decimal places' },
  { key: 'persistency', label: 'Persistency (%)', inputMode: 'decimal', hint: '0–100; up to 1 decimal place' }
];

function invalidate() {
  results = null;
  $('csv').disabled = true;
  $('jpg').disabled = true;
  $('summary').textContent = 'Calculate to refresh results.';
  $('results').replaceChildren();
}

function addField(card, sample, index, field) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field';
  const id = `agent-${index}-${field.key}`;
  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = field.label;
  let control;
  if (field.type === 'select') {
    control = document.createElement('select');
    for (const optionText of field.options) {
      const option = document.createElement('option');
      option.value = optionText;
      option.textContent = optionText;
      control.append(option);
    }
  } else {
    control = document.createElement('input');
    control.type = 'text';
    control.inputMode = field.inputMode;
    control.autocomplete = 'off';
    const hint = document.createElement('small');
    hint.id = `${id}-hint`;
    hint.textContent = field.hint;
    control.setAttribute('aria-describedby', hint.id);
    wrapper.append(label, control, hint);
  }
  control.id = id;
  control.value = sample[field.key];
  control.dataset.index = String(index);
  control.dataset.field = field.key;
  control.addEventListener('input', onEdit);
  control.addEventListener('change', onEdit);
  if (field.type === 'select') wrapper.append(label, control);
  card.append(wrapper);
}

function onEdit(event) {
  const input = event.currentTarget;
  input.removeAttribute('aria-invalid');
  invalidate();
  $('error').textContent = '';
  $('status').textContent = 'Inputs changed. Recalculate before exporting.';
}

function loadSamples() {
  invalidate();
  $('error').textContent = '';
  $('inputs').replaceChildren();
  samples.forEach((sample, index) => {
    const card = document.createElement('article');
    card.className = 'agent-card';
    const heading = document.createElement('h3');
    heading.textContent = sample.name;
    const id = document.createElement('p');
    id.className = 'agent-id';
    id.textContent = sample.id;
    const grid = document.createElement('div');
    grid.className = 'input-grid';
    for (const field of fields) addField(grid, sample, index, field);
    card.append(heading, id, grid);
    $('inputs').append(card);
  });
  $('calculate').disabled = false;
  $('status').textContent = 'Eight fictional employees loaded.';
}

function readDraft() {
  return samples.map(sample => ({ ...sample }));
}

function renderResults() {
  $('results').replaceChildren();
  for (const result of results) {
    const card = document.createElement('article');
    card.className = 'result-card';
    const heading = document.createElement('h3');
    heading.textContent = `${result.id} · ${result.name}`;
    const role = document.createElement('p');
    role.className = 'result-meta';
    role.textContent = result.role;
    const detail = document.createElement('p');
    detail.textContent = `Combined NSC ${money(result.combinedNscCents)} · Rate ${result.rate}% · Bonus ${money(result.bonusCents)} · ${result.eligible ? 'Eligible' : 'Not eligible'}`;
    const gateList = document.createElement('ul');
    gateList.className = 'result-gates';
    for (const gate of result.gates) {
      const item = document.createElement('li');
      const status = gate.status === 'met' ? 'Met:' : gate.status === 'waived' ? 'Waived:' : 'Not met:';
      item.textContent = `${status} ${gate.label}`;
      gateList.append(item);
    }
    const message = document.createElement('p');
    message.className = 'result-message';
    message.textContent = result.message;
    card.append(heading, role, detail, gateList, message);
    $('results').append(card);
  }
}

function calculateTeam() {
  invalidate();
  $('error').textContent = '';
  const draft = readDraft();
  for (const input of $('inputs').querySelectorAll('input, select')) {
    input.removeAttribute('aria-invalid');
    draft[Number(input.dataset.index)][input.dataset.field] = input.value;
  }

  try {
    results = draft.map((record, index) => {
      try {
        return calculate(record);
      } catch (error) {
        const card = $('inputs').children[index];
        for (const input of card.querySelectorAll('input, select')) input.setAttribute('aria-invalid', 'true');
        card.querySelector('input, select').focus();
        throw new Error(`${record.name}: ${error.message}`);
      }
    });
  } catch (error) {
    $('error').textContent = error.message;
    $('status').textContent = 'Correct the highlighted record before calculating.';
    return;
  }

  const total = results.reduce((sum, result) => sum + result.bonusCents, 0);
  const eligibleCount = results.filter(result => result.eligible).length;
  $('summary').textContent = `${results.length} agents · ${eligibleCount} eligible · Total ${money(total)}`;
  renderResults();
  $('csv').disabled = false;
  $('jpg').disabled = false;
  $('status').textContent = 'Calculation complete. CSV and JPG reports are ready.';
  $('summary').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('summary').focus({ preventScroll: true });
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function wrapText(context, text, maxWidth) {
  if (!context || typeof context.measureText !== 'function') {
    throw new TypeError('wrapText requires a canvas context with a measureText method.');
  }
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function reportSnapshot() {
  return results.map(result => ({
    ...result,
    gates: result.gates.map(gate => ({ ...gate }))
  }));
}

export function buildJpg(snapshot) {
  const width = 1500;
  const margin = 58;
  const contentWidth = width - margin * 2;
  const canvas = document.createElement('canvas');
  const measure = canvas.getContext('2d');
  if (!measure) throw new Error('Canvas text measurement is unavailable.');

  measure.font = '700 36px system-ui, sans-serif';
  const titleLines = wrapText(measure, 'Example Office Services — Year-End Bonus Summary', contentWidth);
  measure.font = '20px system-ui, sans-serif';
  const demoLines = wrapText(measure, `FICTIONAL DEMONSTRATION DATA | ${rules.period} | HKD | ${rules.version}`, contentWidth);
  const eligibleCount = snapshot.filter(result => result.eligible).length;
  const total = snapshot.reduce((sum, result) => sum + result.bonusCents, 0);
  measure.font = '700 26px system-ui, sans-serif';
  const summaryLines = wrapText(measure, `${snapshot.length} agents | ${eligibleCount} eligible | Total ${money(total)}`, contentWidth);

  const blocks = snapshot.map(result => {
    const gateLine = result.gates.map(gate => {
      const mark = gate.status === 'met' ? 'Met' : gate.status === 'waived' ? 'Waived' : 'Not met';
      return `${mark}: ${gate.label}`;
    }).join(' | ');
    measure.font = '700 23px system-ui, sans-serif';
    const headingLines = wrapText(measure, `${result.id} · ${result.name}`, contentWidth);
    measure.font = '18px system-ui, sans-serif';
    const roleLines = wrapText(measure, `Role: ${result.role}`, contentWidth);
    const metricsLines = wrapText(measure, `Combined NSC ${money(result.combinedNscCents)} | Rate ${result.rate}% | Bonus ${money(result.bonusCents)} | ${result.eligible ? 'Eligible' : 'Not eligible'}`, contentWidth);
    measure.font = '17px system-ui, sans-serif';
    const gateLines = wrapText(measure, `Gates — ${gateLine}`, contentWidth);
    measure.font = '18px system-ui, sans-serif';
    const messageLines = wrapText(measure, result.message, contentWidth);
    const height = 24 + headingLines.length * 31 + roleLines.length * 26 +
      metricsLines.length * 26 + gateLines.length * 25 + messageLines.length * 25 + 22;
    return { result, headingLines, roleLines, metricsLines, gateLines, messageLines, height };
  });

  const recap = 'Rules recap: Agent gates are persistency ≥88%, 10 net cases, and at least one Life, Health, or Balanced route. Senior Manager and above need persistency ≥80% only. Combined NSC is life AFYP plus general NSC; the highest reached rate applies to all combined NSC. Bonuses round half up to cents.';
  measure.font = '17px system-ui, sans-serif';
  const recapLines = wrapText(measure, recap, contentWidth);
  const replyTitle = 'Please reply to your manager: are you going to make the run?';
  const replyText = 'Reply Yes, No or Not sure for your next rate, so your manager can plan support for the team.';
  measure.font = '700 23px system-ui, sans-serif';
  const replyTitleLines = wrapText(measure, replyTitle, contentWidth - 48);
  measure.font = '18px system-ui, sans-serif';
  const replyLines = wrapText(measure, replyText, contentWidth - 48);

  const replyBoxHeight = 24 + replyTitleLines.length * 31 + replyLines.length * 27 + 26;
  const boxTop = 42 + titleLines.length * 44 + demoLines.length * 28 + 20 +
    summaryLines.length * 34 + 12 +
    blocks.reduce((sum, block) => sum + block.height + 13, 0) +
    15 + recapLines.length * 25 + 20;
  const height = boxTop + replyBoxHeight + 36 + 30;

  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas rendering is unavailable.');
  context.scale(2, 2);
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, width, height);

  let y = 42;
  context.fillStyle = '#3B2A20';
  context.font = '700 36px system-ui, sans-serif';
  for (const line of titleLines) {
    context.fillText(line, margin, y);
    y += 44;
  }
  context.fillStyle = '#6B5547';
  context.font = '20px system-ui, sans-serif';
  for (const line of demoLines) {
    context.fillText(line, margin, y);
    y += 28;
  }
  y += 20;
  context.fillStyle = '#B4472A';
  context.font = '700 26px system-ui, sans-serif';
  for (const line of summaryLines) {
    context.fillText(line, margin, y);
    y += 34;
  }
  y += 12;

  for (const [index, block] of blocks.entries()) {
    context.fillStyle = index % 2 === 0 ? '#FFF8F0' : '#FFFFFF';
    context.strokeStyle = '#D9C7B5';
    context.lineWidth = 1;
    context.fillRect(margin - 14, y, contentWidth + 28, block.height);
    context.strokeRect(margin - 14, y, contentWidth + 28, block.height);
    let textY = y + 29;
    context.fillStyle = '#3B2A20';
    context.font = '700 23px system-ui, sans-serif';
    for (const line of block.headingLines) {
      context.fillText(line, margin, textY);
      textY += 31;
    }
    context.font = '18px system-ui, sans-serif';
    context.fillStyle = '#6B5547';
    for (const line of block.roleLines) {
      context.fillText(line, margin, textY);
      textY += 26;
    }
    context.fillStyle = '#3B2A20';
    for (const line of block.metricsLines) {
      context.fillText(line, margin, textY);
      textY += 26;
    }
    context.font = '17px system-ui, sans-serif';
    context.fillStyle = '#3B2A20';
    for (const line of block.gateLines) {
      context.fillText(line, margin, textY);
      textY += 25;
    }
    context.font = '18px system-ui, sans-serif';
    context.fillStyle = '#3B2A20';
    for (const line of block.messageLines) {
      context.fillText(line, margin, textY);
      textY += 25;
    }
    y += block.height + 13;
  }

  y += 15;
  context.font = '17px system-ui, sans-serif';
  context.fillStyle = '#3B2A20';
  for (const line of recapLines) {
    context.fillText(line, margin, y);
    y += 25;
  }
  y += 20;
  context.fillStyle = '#F7E7DC';
  context.fillRect(margin - 4, boxTop, contentWidth + 8, replyBoxHeight);
  context.strokeStyle = '#B4472A';
  context.lineWidth = 2;
  context.strokeRect(margin - 4, boxTop, contentWidth + 8, replyBoxHeight);
  y = boxTop + 33;
  context.fillStyle = '#3B2A20';
  context.font = '700 23px system-ui, sans-serif';
  for (const line of replyTitleLines) {
    context.fillText(line, margin + 16, y);
    y += 31;
  }
  context.font = '18px system-ui, sans-serif';
  for (const line of replyLines) {
    context.fillText(line, margin + 16, y);
    y += 27;
  }
  y = boxTop + replyBoxHeight + 36;
  context.fillStyle = '#6B5547';
  context.font = '17px system-ui, sans-serif';
  context.fillText('Bonus, Explained. · © 2026 Sophie Tai · Prototype · All rights reserved.', margin, y);

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob
      ? resolve(blob)
      : reject(new Error('The browser could not encode the JPG report.')), 'image/jpeg', 0.92);
  });
}

async function exportJpg() {
  if (!results || exportInProgress) return;
  exportInProgress = true;
  const snapshot = reportSnapshot();
  $('jpg').disabled = true;
  $('error').textContent = '';
  try {
    const blob = await buildJpg(snapshot);
    download(blob, 'fictional-bonus-summary-year-end-2026.jpg');
    $('status').textContent = 'JPG download requested. It reflects the results snapshot taken at export time.';
  } catch (error) {
    $('error').textContent = `JPG export failed: ${error.message}`;
    $('status').textContent = 'The JPG report could not be exported.';
    console.error(error);
  } finally {
    exportInProgress = false;
    $('jpg').disabled = !results;
  }
}

$('load').addEventListener('click', loadSamples);
$('calculate').addEventListener('click', calculateTeam);
$('csv').addEventListener('click', () => {
  if (results) {
    download(new Blob([makeCSV(results)], { type: 'text/csv;charset=utf-8' }), 'fictional-bonus-report-year-end-2026.csv');
  }
});
$('jpg').addEventListener('click', exportJpg);
