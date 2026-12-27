import { samples } from './rules.js';
import { calculate, EMPHASIS, makeCSV, money, nscBreakdown } from './calculator.js';
import { buildJpg, paginate, reportFilename, selectResults } from './report.js';
import { displayName, moneyZh } from './i18n.js';

const $ = id => document.getElementById(id);
let results = null;
let selection = new Set();
let timer;
let generation = 0;
const cache = new Map();
let prepared = null;
let locale = 'en';

const getFields = () => [
  { key: 'role', label: 'Role', type: 'select', options: locale === 'zh-HK'
    ? [{ value: 'Agent', text: '代理人' }, { value: 'Senior Manager and above', text: '高級職級' }]
    : ['Agent', 'Senior Manager and above'] },
  { key: 'netCases', label: locale === 'zh-HK' ? '保單數目' : 'Net cases', inputMode: 'numeric', hint: 'Whole number' },
  { key: 'hpCases', label: 'H&P cases', inputMode: 'numeric', hint: 'Whole number' },
  { key: 'lifeAfyp', label: 'Life AFYP (HKD)', inputMode: 'decimal', hint: 'Up to 2 decimal places' },
  { key: 'generalNsc', label: 'General NSC (HKD)', inputMode: 'decimal', hint: 'Up to 2 decimal places' },
  { key: 'persistency', label: locale === 'zh-HK' ? '續保率 (%)' : 'Persistency (%)', inputMode: 'decimal', hint: '0–100; up to 1 decimal place' }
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
  $('share').textContent = locale === 'zh-HK' ? '分享' : 'Share';
  $('select-all').disabled = true;
  $('clear-selection').disabled = true;
  $('selection').replaceChildren();
  $('selection-help').textContent = 'Calculate to select agents.';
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
  $('status').textContent = 'Eight fictional employees loaded.';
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
      ? (result.role === 'Agent' ? '代理人' : '高級職級')
      : result.role;
    const total = document.createElement('p');
    total.className = 'result-total';
    total.textContent = `${locale === 'zh-HK' ? '合計淨銷售額(NSC)' : 'NSC (total)'} ${locale === 'zh-HK' ? moneyZh(result.combinedNscCents) : money(result.combinedNscCents)}`;
    const breakdown = document.createElement('p');
    breakdown.className = 'result-breakdown';
    breakdown.textContent = nscBreakdown(result, locale);
    const detail = document.createElement('p');
    detail.textContent = locale === 'zh-HK'
      ? `${result.rate}% · 花紅 ${moneyZh(result.bonusCents)} · ${result.eligible ? '合資格' : '不合資格'}`
      : `Rate ${result.rate}% · Bonus ${money(result.bonusCents)} · ${result.eligible ? 'Eligible' : 'Not eligible'}`;
    const gateList = document.createElement('div');
    gateList.className = 'result-gates';
    for (const gate of result.gateLines) {
      const item = document.createElement('p');
      if (gate.bold) {
        const index = gate.text.indexOf(gate.bold);
        const strong = document.createElement('strong');
        strong.textContent = gate.bold;
        item.append(document.createTextNode(gate.text.slice(0, index)), strong, document.createTextNode(gate.text.slice(index + gate.bold.length)));
      } else {
        item.textContent = gate.text;
      }
      gateList.append(item);
    }
    const message = document.createElement('div');
    message.className = 'result-message';
    for (const part of result.messageParts) {
      const line = document.createElement('p');
      line.textContent = part;
      if (part === EMPHASIS) line.className = 'message-emphasis';
      message.append(line);
    }
    card.append(heading, role, total, breakdown, detail, gateList, message);
    $('results').append(card);
  }
}

function calculateTeam() {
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
        throw new Error(`${record.name}: ${error.message}`);
      }
    });
  } catch (error) {
    $('error').textContent = error.message;
    $('status').textContent = 'Correct the highlighted record before calculating.';
    return;
  }
  const total = results.reduce((sum, result) => sum + result.bonusCents, 0);
  $('summary').textContent = locale === 'zh-HK'
    ? `${results.length} agents · ${results.filter(result => result.eligible).length} 合資格 · Total ${moneyZh(total)}`
    : `${results.length} agents · ${results.filter(result => result.eligible).length} eligible · Total ${money(total)}`;
  renderResults();
  $('csv').disabled = false;
  $('select-all').disabled = false;
  $('clear-selection').disabled = false;
  for (const result of results) {
    selection.add(result.id);
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = result.id;
    checkbox.checked = true;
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
    $('share').textContent = 'Share image';
    $('selection-help').textContent = 'Select at least one agent to share or download a JPG.';
    $('status').textContent = 'No agents selected. Select at least one agent to export an image.';
    return;
  }
  $('selection-help').textContent = `${selected.length} agent${selected.length === 1 ? '' : 's'} selected.`;
  $('share').textContent = 'Preparing image...';
  $('status').textContent = 'Preparing the selected report images.';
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
      $('share').textContent = 'Share image';
      $('status').textContent = `${files.length} JPG image${files.length === 1 ? '' : 's'} ready to share or download.`;
    } catch (error) {
      if (current !== generation) return;
      $('share').textContent = 'Share image';
      $('error').textContent = `Unable to prepare the JPG report: ${error.message}`;
      $('status').textContent = 'Report image preparation failed. Change the selection or recalculate to retry.';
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

function applyLocale(nextLocale) {
  locale = nextLocale;
  document.documentElement.lang = locale === 'zh-HK' ? 'zh-Hant-HK' : 'en';
  document.title = locale === 'zh-HK'
    ? '年終花紅指南 | 年終花紅計算機'
    : 'Bonus, Explained. | Fictional Bonus Calculator';
  $('site-title').textContent = locale === 'zh-HK' ? '年終花紅指南' : 'Bonus, Explained.';
  $('language-en').setAttribute('aria-pressed', String(locale === 'en'));
  $('language-zh').setAttribute('aria-pressed', String(locale === 'zh-HK'));

  if (locale === 'zh-HK') {
    $('hero-placeholder').textContent = '[待翻譯：hero line]';
    $('story-title').textContent = '[待翻譯：Why I built this]';
    $('story-placeholder').textContent = '[待翻譯：Why I built this - paragraph 1]';
    $('story-placeholder-2').textContent = '[待翻譯：Why I built this - paragraph 2]';
    $('tiers-caption').textContent = '虛構合計淨銷售額(NSC)級別 · 年終 2026 · HKD';
    $('nsc-tier-header').textContent = '合計淨銷售額(NSC)由';
    $('tier-rate-header').textContent = '比率';
    $('select-agents-label').textContent = '選擇代理人';
    $('share').textContent = '分享';
    $('jpg').textContent = '下載 JPG';
  } else {
    $('hero-placeholder').textContent = 'This bonus calculator makes the math speak for itself. Seeing the full picture aligns teams on direction so managers stop chasing homework.';
    $('story-title').textContent = 'Why I built this';
    $('story-placeholder').textContent = 'I first made a version of this as an internal tool for a commission-based insurance sales team, before the administration team released its own official calculator. It was for team internal use only; the real scheme had several moving parts, so working it out by hand was slow and error-prone.';
    $('story-placeholder-2').textContent = 'This public portfolio demo is independently fictional. It shows why a bonus is not just one number: several gates, combined credit, tiered rates, and role-based exceptions all shape the result.';
    $('tiers-caption').textContent = 'Fictional NSC (total) tiers · Year-end 2026 · HKD';
    $('nsc-tier-header').textContent = 'NSC (total) from';
    $('tier-rate-header').textContent = 'Rate';
    $('select-agents-label').textContent = 'Select agents for the JPG report';
    $('share').textContent = 'Share';
    $('jpg').textContent = 'Download JPG';
  }

  invalidate();
  if ($('inputs').children.length) loadSamples();
}

$('language-en').addEventListener('click', () => applyLocale('en'));
$('language-zh').addEventListener('click', () => applyLocale('zh-HK'));

$('load').addEventListener('click', loadSamples);
$('calculate').addEventListener('click', calculateTeam);
$('csv').addEventListener('click', () => {
  if (!results) return;
  download(new Blob([makeCSV(results, locale)], { type: 'text/csv;charset=utf-8' }), 'fictional-bonus-report-year-end-2026.csv');
  $('status').textContent = 'CSV download requested for all calculated agents.';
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
  $('status').textContent = `${prepared.length} JPG download${prepared.length === 1 ? '' : 's'} requested.`;
});
$('share').addEventListener('click', () => {
  if (!prepared) return;
  $('error').textContent = '';
  $('status').textContent = 'Opening the share sheet.';
  const failed = error => {
    if (error.name === 'AbortError') {
      $('status').textContent = 'Sharing cancelled.';
    } else {
      $('status').textContent = 'Sharing failed. Use Download JPG instead.';
      $('error').textContent = 'Sharing failed. Use Download JPG instead.';
      console.error(error);
    }
  };
  try {
    navigator.share({ files: prepared }).then(() => {
      $('status').textContent = 'Sharing completed.';
    }).catch(failed);
  } catch (error) {
    failed(error);
  }
});
