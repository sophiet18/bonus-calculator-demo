import { rules } from './rules.js';
import { displayName, moneyZh } from './i18n.js';

export const money = cents => `HK$${(cents / 100).toLocaleString('en-HK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})}`;
export const nscBreakdown = (result, locale = 'en') =>
  locale === 'zh-HK'
    ? `人壽產品業績 ${moneyZh(result.lifeAfypCents)} + Other products ${moneyZh(result.generalNscCents)}`
    : `Life products (AFYP) ${money(result.lifeAfypCents)} + Other products ${money(result.generalNscCents)}`;
export const EMPHASIS = 'Settle here, or make the run.';

export function parseCents(value) {
  const text = String(value ?? '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
    throw new Error('Amount must contain digits and at most two decimal places.');
  }
  const [whole, fraction = ''] = text.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > rules.maximumCents) {
    throw new Error('Amount must not exceed HK$1,000,000,000.00.');
  }
  return cents;
}

function parseWholeNumber(value, label) {
  const text = String(value ?? '');
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) {
    throw new Error(`${label} must be a non-negative whole number.`);
  }
  return Number(text);
}

function parsePersistency(value) {
  const text = String(value ?? '');
  const persistency = Number(text);
  if (!/^\d+(?:\.\d)?$/.test(text) || persistency > 100) {
    throw new Error('Persistency must be 0–100 with at most one decimal place.');
  }
  return persistency;
}

function tierFor(cents) {
  return rules.tiers.reduce((tier, candidate) =>
    candidate.thresholdCents <= cents ? candidate : tier, rules.tiers[0]);
}

function roundedBonus(cents, rate) {
  return Math.floor((cents * rate + 50) / 100);
}

function shortfall(count, unit) {
  return `${count} more ${unit}${count === 1 ? '' : 's'}`;
}

function productShortfall(lifeAfypCents, hpCases) {
  const lifeGap = Math.max(0, rules.agent.lifeRouteCents - lifeAfypCents);
  const healthGap = Math.max(0, rules.agent.healthRouteCases - hpCases);
  const balancedLifeGap = Math.max(0, rules.agent.balancedRouteCents - lifeAfypCents);
  const balancedHealthGap = Math.max(0, rules.agent.balancedRouteCases - hpCases);
  const life = `Life route: ${money(lifeGap)} more AFYP`;
  const health = `Health route: ${shortfall(healthGap, 'H&P case')}`;
  const balanced = `Balanced route: ${money(balancedLifeGap)} more AFYP and ${shortfall(balancedHealthGap, 'H&P case')}`;
  return `close any one: ${life}; ${health}; ${balanced}`;
}

function resultMessageParts(result, eligibleRate, nextTier, locale = 'en') {
  if (locale === 'zh-HK') {
    if (result.eligible) {
      if (!nextTier) return ['您已達成最高花紅比率'];
      const nextBonus = roundedBonus(nextTier.thresholdCents, nextTier.rate);
      const uplift = nextBonus - result.bonusCents;
      return [
        `您已經達成${result.rate}%(預計花紅${moneyZh(result.bonusCents)})`,
        `您尚欠NSC ${moneyZh(nextTier.thresholdCents - result.combinedNscCents)}合資格取得${nextTier.rate}%花紅比率，這將令您的花紅最少增加${moneyZh(uplift)}，至少達${moneyZh(nextBonus)}`,
        '就此為止，還是繼續努力爭取？'
      ];
    }
    const hypotheticalBonus = roundedBonus(result.combinedNscCents, eligibleRate);
    return [`當您合資格取得年終花紅，您的NSC ${moneyZh(result.combinedNscCents)}將會帶來${eligibleRate}%花紅比率，即花紅${moneyZh(hypotheticalBonus)}`];
  }
  if (result.eligible) {
    if (!nextTier) return [`You have reached the top rate of ${result.rate}% (${money(result.bonusCents)}).`];
    const gap = nextTier.thresholdCents - result.combinedNscCents;
    const nextBonus = roundedBonus(nextTier.thresholdCents, nextTier.rate);
    const uplift = nextBonus - result.bonusCents;
    return [
      `You already have ${result.rate}% (${money(result.bonusCents)}).`,
      `You are ${money(gap)} NSC away from ${nextTier.rate}%, which would lift your bonus to at least ${money(nextBonus)} (+${money(uplift)}).`,
      EMPHASIS
    ];
  }
  const hypotheticalBonus = roundedBonus(result.combinedNscCents, eligibleRate);
  return [`Once eligible, ${money(result.combinedNscCents)} NSC would pay ${eligibleRate}% (${money(hypotheticalBonus)}).`];
}

function compactGates(result, routes) {
  if (result.eligible) {
    if (result.role !== 'Agent') {
      return [{ text: `Entry gates met · Senior role: only persistency of ${rules.senior.persistencyMinimum}% or more required` }];
    }
    const [first, ...others] = routes;
    return [{
      text: `All entry gates met · Qualified through the ${first} route${others.length ? ` (also met: ${others.map(route => `${route} route`).join(', ')})` : ''}`,
      bold: `${first} route`
    }];
  }
  const names = ['persistency', 'net cases', 'product route'];
  const met = result.gates.flatMap((gate, index) => {
    if (gate.status !== 'met') return [];
    return [index === 2 && gate.route ? `${names[index]} (${gate.route} route)` : names[index]];
  });
  const lines = met.length ? [{ text: `Met: ${met.join(', ')}` }] : [];
  result.gates.forEach((gate, index) => {
    if (gate.status !== 'not met') return;
    const detail = index === 0
      ? `${((result.role === 'Agent' ? rules.agent.persistencyMinimum : rules.senior.persistencyMinimum) - result.persistency).toFixed(1)} more points needed`
      : index === 1 ? `${rules.agent.netCasesMinimum - result.netCases} more needed` : gate.shortfall;
    lines.push({ text: `Not met: ${gate.label} (${detail})` });
  });
  return lines;
}

export function calculate(record, locale = 'en') {
  const role = String(record.role ?? '');
  if (role !== 'Agent' && role !== 'Senior Manager and above') {
    throw new Error('Role must be Agent or Senior Manager and above.');
  }
  const netCases = parseWholeNumber(record.netCases, 'Net cases');
  const hpCases = parseWholeNumber(record.hpCases, 'H&P cases');
  const lifeAfypCents = parseCents(record.lifeAfyp);
  const generalNscCents = parseCents(record.generalNsc);
  const persistency = parsePersistency(record.persistency);
  const combinedNscCents = lifeAfypCents + generalNscCents;
  const senior = role === 'Senior Manager and above';
  const persistencyMinimum = senior ? rules.senior.persistencyMinimum : rules.agent.persistencyMinimum;
  const persistencyMet = persistency >= persistencyMinimum;
  const lifeRouteMet = lifeAfypCents >= rules.agent.lifeRouteCents;
  const healthRouteMet = hpCases >= rules.agent.healthRouteCases;
  const balancedRouteMet = lifeAfypCents >= rules.agent.balancedRouteCents &&
    hpCases >= rules.agent.balancedRouteCases;
  const productRouteMet = lifeRouteMet || healthRouteMet || balancedRouteMet;
  const productRoute = lifeRouteMet ? 'Life' : healthRouteMet ? 'Health' : balancedRouteMet ? 'Balanced' : null;
  const gates = [
    {
      label: `Persistency at least ${persistencyMinimum}%`,
      status: persistencyMet ? 'met' : 'not met',
      shortfall: `${(persistencyMinimum - persistency).toFixed(1)} more persistency ${persistencyMinimum - persistency === 1 ? 'point' : 'points'}`
    },
    {
      label: `Net cases at least ${rules.agent.netCasesMinimum}`,
      status: senior ? 'waived' : netCases >= rules.agent.netCasesMinimum ? 'met' : 'not met',
      shortfall: shortfall(Math.max(0, rules.agent.netCasesMinimum - netCases), 'net case')
    },
    {
      label: `At least one product route (Life, Health, or Balanced)${!senior && productRoute ? ` — ${productRoute} route` : ''}`,
      status: senior ? 'waived' : productRouteMet ? 'met' : 'not met',
      shortfall: productShortfall(lifeAfypCents, hpCases),
      route: senior ? null : productRoute
    }
  ];
  const eligible = senior ? persistencyMet : persistencyMet &&
    netCases >= rules.agent.netCasesMinimum && productRouteMet;
  const tier = tierFor(combinedNscCents);
  const rate = eligible ? tier.rate : 0;
  const bonusCents = roundedBonus(combinedNscCents, rate);
  const eligibleRate = tier.rate;
  const nextTier = rules.tiers.find(candidate =>
    candidate.thresholdCents > combinedNscCents && candidate.rate > rate) ?? null;
  const result = {
    ...record,
    role,
    netCases,
    hpCases,
    lifeAfypCents,
    generalNscCents,
    combinedNscCents,
    persistency,
    eligible,
    rate,
    bonusCents,
    gates,
    nextRate: eligible && nextTier ? nextTier.rate : '',
    nscToNextRateCents: eligible && nextTier ? nextTier.thresholdCents - combinedNscCents : '',
    messageParts: [],
    gateLines: [],
    message: ''
  };
  const routes = [['Life', lifeRouteMet], ['Health', healthRouteMet], ['Balanced', balancedRouteMet]]
    .filter(([, met]) => met).map(([name]) => name);
  result.gateLines = compactGates(result, routes);
  if (locale === 'zh-HK') {
    result.gateLines = result.eligible
      ? (senior
        ? [{ text: '已符合所有年終花紅門檻 · 高級職級' }]
        : (routes.includes('Life')
          ? [{
            text: '已符合所有年終花紅門檻 · 憑人壽業績路徑合資格取得年終花紅',
            bold: '人壽業績路徑'
          }]
          : result.gateLines))
      : result.gateLines;
  }
  result.messageParts = resultMessageParts(result, eligibleRate, eligible ? nextTier : null, locale);
  result.message = result.messageParts.join(' ');
  return result;
}

export function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function makeCSV(results, locale = 'en') {
  const headers = locale === 'zh-HK' ? [
    '虛構示範數據', 'Period', 'Rule version', 'Employee ID', 'First name', 'Role',
    '保單數目', 'H&P cases', '人壽產品業績 (HKD)', '淨銷售額(NSC) (HKD)', '合計淨銷售額(NSC) (HKD)',
    '續保率 (%)', '合資格', '比率 (%)', '花紅 (HKD)', 'Next rate (%)',
    'NSC to next rate (HKD)', 'Explanation'
  ] : [
    'Fictional marker', 'Period', 'Rule version', 'Employee ID', 'First name', 'Role',
    'Net cases', 'H&P cases', 'Life AFYP (HKD)', 'General NSC (HKD)', 'NSC (total) (HKD)',
    'Persistency (%)', 'Eligible', 'Rate (%)', 'Bonus (HKD)', 'Next rate (%)',
    'NSC to next rate (HKD)', 'Explanation'
  ];
  const rows = [headers];
  for (const result of results) {
    rows.push([
      locale === 'zh-HK' ? '虛構示範數據' : 'FICTIONAL DEMONSTRATION DATA',
      rules.period, rules.version, result.id, displayName(result, locale),
      result.role, result.netCases, result.hpCases, (result.lifeAfypCents / 100).toFixed(2),
      (result.generalNscCents / 100).toFixed(2), (result.combinedNscCents / 100).toFixed(2),
      result.persistency.toFixed(1), result.eligible ? '合資格' : '不合資格', result.rate,
      (result.bonusCents / 100).toFixed(2), result.nextRate,
      result.nscToNextRateCents === '' ? '' : (result.nscToNextRateCents / 100).toFixed(2),
      [...result.gateLines.map(line => line.text), result.message].join('; ')
    ]);
  }
  const total = results.reduce((sum, result) => sum + result.bonusCents, 0);
  const totalRow = Array(headers.length).fill('');
  totalRow[0] = 'TOTAL';
  totalRow[1] = rules.period;
  totalRow[2] = rules.version;
  totalRow[14] = (total / 100).toFixed(2);
  totalRow[17] = 'Sum of individually rounded bonuses';
  rows.push(totalRow);
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
