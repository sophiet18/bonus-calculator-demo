import { samples } from './rules.js';
import { calculate, EMPHASIS, makeCSV, money, nscBreakdown } from './calculator.js';
import { buildJpg, paginate, reportFilename, selectResults } from './report.js';
import { applyStaticLocale, displayName, moneyZh, z, zhCalculationError, zhDownloads, zhReady, zhReportError, zhRole, zhSelected, zhSummary } from './i18n.js';

const $ = id => document.getElementById(id);
function appendChineseText(element, text) {
  const pattern = /(?:人壽產品業績\(AFYP\)|其他產品|合計淨銷售額\(NSC\)|NSC)\s+HK\$[\d,.]+|HK\$[\d,.]+/g;
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    element.append(document.createTextNode(text.slice(offset, match.index)));
    const span = document.createElement('span');
    span.className = 'amount-unit';
    span.textContent = match[0];
    element.append(span);
    offset = match.index + match[0].length;
  }
  element.append(document.createTextNode(text.slice(offset)));
}
let results = null;
let selection = new Set();
let timer;
let generation = 0;
const cache = new Map();
let prepared = null;
let locale = 'en';

const getFields = () => [
  { key: 'role', label: locale === 'zh-HK' ? z('role') : 'Role', type: 'select', options: locale === 'zh-HK'
    ? [{ value: 'Agent', text: z('agent') }, { value: 'Senior Manager and above', text: z('senior') }]
    : ['Agent', 'Senior Manager and above'] },
  { key: 'netCases', label: locale === 'zh-HK' ? z('netCases') : 'Net cases', inputMode: 'numeric', hint: locale === 'zh-HK' ? z('whole') : 'Whole number' },
  { key: 'hpCases', label: locale === 'zh-HK' ? z('hpCases') : 'H&P cases', inputMode: 'numeric', hint: locale === 'zh-HK' ? z('whole') : 'Whole number' },
  { key: 'lifeAfyp', label: locale === 'zh-HK' ? z('lifeAfyp') : 'Life AFYP (HKD)', inputMode: 'decimal', hint: locale === 'zh-HK' ? z('decimals') : 'Up to 2 decimal places' },
  { key: 'generalNsc', label: locale === 'zh-HK' ? z('generalNsc') : 'General NSC (HKD)', inputMode: 'decimal', hint: locale === 'zh-HK' ? z('decimals') : 'Up to 2 decimal places' },
  { key: 'persistency', label: locale === 'zh-HK' ? z('persistency') : 'Persistency (%)', inputMode: 'decimal', hint: locale === 'zh-HK' ? z('persistencyHint') : '0–100; up to 1 decimal place' }
];

function invalidate() {
  results = null;
  selection.clear();
  clearTimeout(timer);
  generation++;
  prepared = null;
  cache.clear();
  $('csv').disabled = true;
  $('share').disabled = true;
  $('jpg').disabled = true;
  $('share').textContent = locale === 'zh-HK' ? z('share') : 'Share';
  $('select-all').disabled = true;
  $('clear-selection').disabled = true;
  $('selection').replaceChildren();
  $('selection-help').textContent = locale === 'zh-HK' ? z('selectAfter') : 'Calculate to select agents.';
  $('summary').textContent = locale === 'zh-HK' ? z('refresh') : 'Calculate to refresh results.';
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
      if (typeof optionText === 'object') {
        option.value = optionText.value;
        option.textContent = optionText.text;
      } else {
        option.value = optionText;
        option.textContent = optionText;
      }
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
  event.currentTarget.removeAttribute('aria-invalid');
  invalidate();
  $('error').textContent = '';
  $('status').textContent = locale === 'zh-HK' ? z('edited') : 'Inputs changed. Recalculate before exporting.';
}

function loadSamples(records = samples) {
  invalidate();
  $('error').textContent = '';
  $('inputs').replaceChildren();
  records.forEach((sample, index) => {
    const card = document.createElement('article');
    card.className = 'agent-card';
    const heading = document.createElement('h3');
    heading.textContent = displayName(sample, locale);
    const id = document.createElement('p');
    id.className = 'agent-id';
    id.textContent = sample.id;
    const grid = document.createElement('div');
    grid.className = 'input-grid';
    for (const field of getFields()) addField(grid, sample, index, field);
    card.append(heading, id, grid);
    $('inputs').append(card);
  });
  $('calculate').disabled = false;
  $('status').textContent = locale === 'zh-HK' ? z('loaded') : 'Eight fictional employees loaded.';
}

function renderResults() {
  $('results').replaceChildren();
  for (const result of results) {
    const card = document.createElement('article');
    card.className = `result-card ${result.eligible ? 'eligible' : 'not-eligible'}`;
    const heading = document.createElement('h3');
    heading.textContent = `${result.id} · ${displayName(result, locale)}`;
    const role = document.createElement('p');
    role.className = 'result-meta';
    role.textContent = locale === 'zh-HK'
      ? `${z('role')}：${zhRole(result.role)}`
      : result.role;
    const total = document.createElement('p');
    total.className = 'result-total';
    const totalText = `${locale === 'zh-HK' ? z('totalNsc') : 'NSC (total)'} ${locale === 'zh-HK' ? moneyZh(result.combinedNscCents) : money(result.combinedNscCents)}`;
    if (locale === 'zh-HK') appendChineseText(total, totalText);
    else total.textContent = totalText;
    const breakdown = document.createElement('p');
    breakdown.className = 'result-breakdown';
    if (locale === 'zh-HK') appendChineseText(breakdown, nscBreakdown(result, locale));
    else breakdown.textContent = nscBreakdown(result, locale);
    const detail = document.createElement('p');
    detail.textContent = locale === 'zh-HK'
      ? `${z('rate')} ${result.rate}% · ${z('bonus')} ${moneyZh(result.bonusCents)} · ${result.eligible ? z('eligible') : z('ineligible')}`
      : `Rate ${result.rate}% · Bonus ${money(result.bonusCents)} · ${result.eligible ? 'Eligible' : 'Not eligible'}`;
    const gateList = document.createElement('div');
    gateList.className = 'result-gates';
    for (const gate of result.gateLines) {
      const item = document.createElement('p');
      const text = locale === 'zh-HK' ? gate.text.replace(' · ', '\n') : gate.text;
      if (gate.bold) {
        const index = text.indexOf(gate.bold);
        const strong = document.createElement('strong');
        strong.textContent = gate.bold;
        item.append(document.createTextNode(text.slice(0, index)), strong, document.createTextNode(text.slice(index + gate.bold.length)));
      } else {
        item.textContent = text;
      }
      gateList.append(item);
    }
    const message = document.createElement('div');
    message.className = 'result-message';
    for (const part of result.messageParts) {
      const line = document.createElement('p');
      if (locale === 'zh-HK') appendChineseText(line, part);
      else line.textContent = part;
      if (part === EMPHASIS || part === z('emphasis')) line.className = 'message-emphasis';
      message.append(line);
    }
    card.append(heading, role, total, breakdown, detail, gateList, message);
    $('results').append(card);
  }
}

function calculateTeam(previousSelection = null) {
  invalidate();
  $('error').textContent = '';
  const draft = samples.map(sample => ({ ...sample }));
  for (const input of $('inputs').querySelectorAll('input, select')) {
    input.removeAttribute('aria-invalid');
    draft[Number(input.dataset.index)][input.dataset.field] = input.value;
  }
  try {
    results = draft.map((record, index) => {
      try {
        return calculate(record, locale);
      } catch (error) {
        const card = $('inputs').children[index];
        for (const input of card.querySelectorAll('input, select')) input.setAttribute('aria-invalid', 'true');
        card.querySelector('input, select').focus();
        throw new Error(`${displayName(record, locale)}: ${locale === 'zh-HK' ? zhCalculationError(error.message) : error.message}`);
      }
    });
  } catch (error) {
    $('error').textContent = error.message;
    $('status').textContent = locale === 'zh-HK' ? z('invalid') : 'Correct the highlighted record before calculating.';
    return;
  }
  const total = results.reduce((sum, result) => sum + result.bonusCents, 0);
  $('summary').textContent = locale === 'zh-HK'
    ? zhSummary(results.length, results.filter(result => result.eligible).length, total)
    : `${results.length} agents · ${results.filter(result => result.eligible).length} eligible · Total ${money(total)}`;
  renderResults();
  $('csv').disabled = false;
  $('select-all').disabled = false;
  $('clear-selection').disabled = false;
  for (const result of results) {
    if (!previousSelection || previousSelection.has(result.id)) selection.add(result.id);
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = result.id;
    checkbox.checked = selection.has(result.id);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selection.add(result.id);
      else selection.delete(result.id);
      scheduleImages();
    });
    label.append(checkbox, document.createTextNode(` ${displayName(result, locale)} · ${result.id}`));
    $('selection').append(label);
  }
  scheduleImages();
  $('summary').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('summary').focus({ preventScroll: true });
}

function scheduleImages() {
  clearTimeout(timer);
  const current = ++generation;
  prepared = null;
  $('share').disabled = true;
  $('jpg').disabled = true;
  $('error').textContent = '';
  const selected = selectResults(results, selection);
  if (!selected.length) {
    $('share').textContent = locale === 'zh-HK' ? z('share') : 'Share image';
    $('selection-help').textContent = locale === 'zh-HK' ? z('noneSelected') : 'Select at least one agent to share or download a JPG.';
    $('status').textContent = locale === 'zh-HK' ? z('noneSelected') : 'No agents selected. Select at least one agent to export an image.';
    return;
  }
  $('selection-help').textContent = locale === 'zh-HK' ? zhSelected(selected.length) : `${selected.length} agent${selected.length === 1 ? '' : 's'} selected.`;
  $('share').textContent = locale === 'zh-HK' ? z('preparing') : 'Preparing image...';
  $('status').textContent = locale === 'zh-HK' ? z('preparingStatus') : 'Preparing the selected report images.';
  const key = JSON.stringify(selected);
  timer = setTimeout(async () => {
    try {
      let files = cache.get(key);
      if (!files) {
        const pages = paginate(selected);
        const date = new Date();
        const blobs = await Promise.all(pages.map((page, index) => buildJpg(page, selected, index + 1, pages.length, date, locale)));
        files = blobs.map((blob, index) => new File([blob], reportFilename(pages[index], selected.length, index + 1, pages.length), { type: 'image/jpeg' }));
        if (current === generation) cache.set(key, files);
      }
      if (current !== generation) return;
      prepared = files;
      $('jpg').disabled = false;
      $('share').disabled = false;
      $('share').textContent = locale === 'zh-HK' ? z('share') : 'Share image';
      $('status').textContent = locale === 'zh-HK' ? zhReady(files.length) : `${files.length} JPG image${files.length === 1 ? '' : 's'} ready to share or download.`;
    } catch (error) {
      if (current !== generation) return;
      $('share').textContent = locale === 'zh-HK' ? z('share') : 'Share image';
      $('error').textContent = locale === 'zh-HK' ? zhReportError(error.message) : `Unable to prepare the JPG report: ${error.message}`;
      $('status').textContent = locale === 'zh-HK' ? z('imageFailed') : 'Report image preparation failed. Change the selection or recalculate to retry.';
      console.error(error);
    }
  }, 300);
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

function supportsFileSharing() {
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function' || typeof File !== 'function') return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const data = canvas.toDataURL('image/jpeg');
    if (!data.startsWith('data:image/jpeg;base64,')) return false;
    const bytes = Uint8Array.from(atob(data.split(',')[1]), character => character.charCodeAt(0));
    const testFile = new File([bytes], 'test.jpg', { type: 'image/jpeg' });
    return navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
}

const canShare = supportsFileSharing();
$('share').hidden = !canShare;
$('share-unavailable').hidden = canShare;
applyStaticLocale(document, 'en');

function applyLocale(nextLocale) {
  if (locale === nextLocale) return;
  const records = samples.map(sample => ({ ...sample }));
  for (const input of $('inputs').querySelectorAll('input, select')) {
    records[Number(input.dataset.index)][input.dataset.field] = input.value;
  }
  const hadInputs = $('inputs').children.length > 0;
  const hadResults = results !== null;
  const previousSelection = new Set(selection);
  locale = nextLocale;
  document.documentElement.lang = locale === 'zh-HK' ? 'zh-Hant-HK' : 'en';
  applyStaticLocale(document, locale);
  $('language-en').setAttribute('aria-pressed', String(locale === 'en'));
  $('language-zh').setAttribute('aria-pressed', String(locale === 'zh-HK'));
  if (hadInputs) {
    loadSamples(records);
    if (hadResults) calculateTeam(previousSelection);
  } else {
    invalidate();
    applyStaticLocale(document, locale);
  }
}

$('language-en').addEventListener('click', () => applyLocale('en'));
$('language-zh').addEventListener('click', () => applyLocale('zh-HK'));

$('load').addEventListener('click', () => loadSamples());
$('calculate').addEventListener('click', () => calculateTeam());
$('csv').addEventListener('click', () => {
  if (!results) return;
  download(new Blob([makeCSV(results, locale)], { type: 'text/csv;charset=utf-8' }), 'fictional-bonus-report-year-end-2026.csv');
  $('status').textContent = locale === 'zh-HK' ? z('csvRequested') : 'CSV download requested for all calculated agents.';
});
for (const [id, checked] of [['select-all', true], ['clear-selection', false]]) {
  $(id).addEventListener('click', () => {
    for (const checkbox of $('selection').querySelectorAll('input')) {
      checkbox.checked = checked;
      if (checked) selection.add(checkbox.value);
      else selection.delete(checkbox.value);
    }
    scheduleImages();
  });
}
$('jpg').addEventListener('click', () => {
  if (!prepared) return;
  for (const file of prepared) download(file, file.name);
  $('status').textContent = locale === 'zh-HK' ? zhDownloads(prepared.length) : `${prepared.length} JPG download${prepared.length === 1 ? '' : 's'} requested.`;
});
$('share').addEventListener('click', () => {
  if (!prepared) return;
  $('error').textContent = '';
  $('status').textContent = locale === 'zh-HK' ? z('openingShare') : 'Opening the share sheet.';
  const failed = error => {
    if (error.name === 'AbortError') {
      $('status').textContent = locale === 'zh-HK' ? z('shareCancelled') : 'Sharing cancelled.';
    } else {
      $('status').textContent = locale === 'zh-HK' ? z('shareFailed') : 'Sharing failed. Use Download JPG instead.';
      $('error').textContent = locale === 'zh-HK' ? z('shareFailed') : 'Sharing failed. Use Download JPG instead.';
      console.error(error);
    }
  };
  try {
    navigator.share({ files: prepared }).then(() => {
      $('status').textContent = locale === 'zh-HK' ? z('shareComplete') : 'Sharing completed.';
    }).catch(failed);
  } catch (error) {
    failed(error);
  }
});
