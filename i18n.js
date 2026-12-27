export const chineseNames = {
  'EX-001': '陳朗晴',
  'EX-002': '李浩然',
  'EX-003': '黃子晴',
  'EX-004': '張樂怡',
  'EX-005': '林柏謙',
  'EX-006': '何曉彤',
  'EX-007': '梁卓賢',
  'EX-008': '鄭凱瑤'
};

export function moneyZh(cents) {
  const amount = (cents / 100).toLocaleString('en-HK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
  return `HK$${amount}`;
}

const zh = {
  role: '職級', agent: '代理人', senior: '高級職級',
  netCases: '保單數目', hpCases: '健康及危疾產品件數',
  lifeAfyp: '人壽產品業績(AFYP) (HKD)', lifeProduct: '人壽產品業績(AFYP)', generalNsc: '一般淨銷售額(NSC) (HKD)',
  persistency: '續保率 (%)', whole: '整數', decimals: '最多兩位小數',
  persistencyHint: '0 至 100，最多一位小數', totalNsc: '合計淨銷售額(NSC)',
  otherProducts: '其他產品', rate: '比率', bonus: '花紅',
  eligible: '合資格', ineligible: '不合資格', share: '分享',
  refresh: '請重新計算以更新結果。', selectAfter: '按「計算花紅」後即可選擇代理人。',
  edited: '資料已更改。請重新計算後才匯出。', loaded: '已載入八位虛構員工。',
  invalid: '請更正標示的資料後再計算。', noneSelected: '請至少選擇一位代理人以分享或下載 JPG。',
  preparing: '正在準備圖片...', preparingStatus: '正在準備所選報告圖片。',
  imageFailed: '報告圖片準備失敗。請更改選擇或重新計算以重試。',
  csvRequested: '已要求下載所有已計算代理人的 CSV。',
  openingShare: '正在開啟分享選單。', shareCancelled: '已取消分享。',
  shareFailed: '分享失敗。請使用「下載 JPG」。', shareComplete: '分享完成。',
  emphasis: '就此為止，還是繼續努力爭取？',
  replyEligible: '請回覆上線經理會否繼續努力爭取年終花紅？',
  replyIneligible: '請回覆上線經理會否補足上述差距，以取得年終花紅？',
  fontError: '無法載入報告字型。請檢查網絡連線後重試。',
  canvasError: '無法使用畫布繪製報告。',
  encodeError: '瀏覽器無法編碼 JPG 報告。',
  routeLife: '人壽業績路徑', routeHealth: '健康及危疾產品路徑', routeBalanced: '均衡產品路徑',
  allGates: '已符合所有年終花紅門檻',
  fictitious: '虛構示範數據', period: '年終 2026', reportTitle: '示例辦公服務 — 年終花紅摘要',
  watermark: '虛構示範 · 不可流傳', footer: '年終花紅指南 · © 2026 Sophie Tai',
  rights: '原型 · 版權所有',
  preparedAt: '準備時間', hkt: '香港時間',
  mixedPrompt: '請查看報告中每位代理人的個人結果及下一步建議。',
  total: '總額', totalExplanation: '各人已四捨五入花紅之總和',
  csvHeaders: ['虛構示範數據', '期間', '規則版本', '員工編號', '姓名', '職級',
    '保單數目', '健康及危疾產品件數', '人壽產品業績 (HKD)', '淨銷售額(NSC) (HKD)', '合計淨銷售額(NSC) (HKD)',
    '續保率 (%)', '合資格', '比率 (%)', '花紅 (HKD)', '下一比率 (%)', '距下一比率尚欠淨銷售額 (HKD)', '說明']
};

export const z = key => {
  if (!(key in zh)) throw new Error(`Missing translation: ${key}`);
  return zh[key];
};
export const reportFontSample = Object.values(zh).flat().join('');
export const zhRoute = name => z({ Life: 'routeLife', Health: 'routeHealth', Balanced: 'routeBalanced' }[name]);
export const zhRole = role => z(role === 'Agent' ? 'agent' : 'senior');
export const zhSummary = (count, eligible, total) => `${count} 位代理人 · ${eligible} 位合資格 · 總額 ${moneyZh(total)}`;
export const zhSelected = count => `已選擇 ${count} 位代理人。`;
export const zhReady = count => `${count} 張 JPG 圖片已準備好，可供分享或下載。`;
export const zhDownloads = count => `已要求下載 ${count} 張 JPG。`;
export const zhPart = (part, total) => `第 ${part} 部分，共 ${total} 部分`;
export const zhPrepared = (name, id) => `為 ${name} (${id}) 準備`;
export function chineseTimestamp(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  return `${z('preparedAt')} ${parts.year}年${parts.month}月${parts.day}日 ${parts.hour}:${parts.minute} ${z('hkt')}`;
}
export const chineseMixedPrompt = () => z('mixedPrompt');
export const zhReportError = message => {
  if (message.includes('font') || message.includes('字型')) return z('fontError');
  if (message.includes('Canvas')) return z('canvasError');
  if (message.includes('encode')) return z('encodeError');
  return z('imageFailed');
};
export const zhCalculationError = message => {
  if (message.startsWith('Role must')) return '職級必須為代理人或高級職級。';
  if (message.startsWith('Amount must contain')) return '金額必須為數字，最多兩位小數。';
  if (message.startsWith('Amount must not exceed')) return '金額不得超過 HK$1,000,000,000。';
  if (message.startsWith('Net cases must')) return '保單數目必須為非負整數。';
  if (message.startsWith('H&P cases must')) return '健康及危疾產品件數必須為非負整數。';
  if (message.startsWith('Persistency must')) return '續保率須介乎 0 至 100，最多一位小數。';
  return message;
};

export function zhMessages(result, eligibleRate, nextTier, projectedBonus) {
  if (result.eligible) {
    if (!nextTier) return ['您已達成最高花紅比率'];
    return [
      `您已經達成${result.rate}%(預計花紅${moneyZh(result.bonusCents)})`,
      `您尚欠NSC ${moneyZh(nextTier.thresholdCents - result.combinedNscCents)}合資格取得${nextTier.rate}%花紅比率，這將令您的花紅最少增加${moneyZh(projectedBonus - result.bonusCents)}，至少達${moneyZh(projectedBonus)}`,
      z('emphasis')
    ];
  }
  return [`當您合資格取得年終花紅，您的NSC ${moneyZh(result.combinedNscCents)}將會帶來${eligibleRate}%花紅比率，即花紅${moneyZh(projectedBonus)}`];
}

export function zhGates(result, routes, rules) {
  const senior = result.role !== 'Agent';
  if (result.eligible) {
    if (senior) return [{ text: `${z('allGates')} · ${z('senior')}：只需續保率達 ${rules.senior.persistencyMinimum}% 或以上` }];
    const [first, ...others] = routes.map(zhRoute);
    return [{
      text: `${z('allGates')} · 憑${first}合資格取得年終花紅${others.length ? `（亦已達成：${others.join('、')}）` : ''}`,
      bold: first
    }];
  }
  const met = result.gates.flatMap((gate, index) => {
    if (gate.status !== 'met') return [];
    return [index === 0 ? '續保率' : index === 1 ? '保單數目' : `產品路徑（${zhRoute(gate.route)}）`];
  });
  const lines = met.length ? [{ text: `已達成：${met.join('、')}` }] : [];
  if (result.gates[0].status === 'not met') {
    const min = senior ? rules.senior.persistencyMinimum : rules.agent.persistencyMinimum;
    lines.push({ text: `未達成：續保率至少 ${min}%（尚差 ${(min - result.persistency).toFixed(1)} 個百分點）` });
  }
  if (result.gates[1].status === 'not met') {
    lines.push({ text: `未達成：保單數目至少 ${rules.agent.netCasesMinimum}（尚差 ${rules.agent.netCasesMinimum - result.netCases}）` });
  }
  if (result.gates[2].status === 'not met') {
    const life = Math.max(0, rules.agent.lifeRouteCents - result.lifeAfypCents);
    const health = Math.max(0, rules.agent.healthRouteCases - result.hpCases);
    const balancedLife = Math.max(0, rules.agent.balancedRouteCents - result.lifeAfypCents);
    const balancedHealth = Math.max(0, rules.agent.balancedRouteCases - result.hpCases);
    lines.push({ text: `未達成：產品路徑（符合以下任何一條：${z('routeLife')}尚差 ${moneyZh(life)}；${z('routeHealth')}尚差 ${health} 件；${z('routeBalanced')}尚差 ${moneyZh(balancedLife)} 及 ${balancedHealth} 件）` });
  }
  return lines;
}

export function applyStaticLocale(root, locale) {
  for (const element of root.querySelectorAll('[data-zh]')) {
    if (!Object.hasOwn(element.dataset, 'en')) element.dataset.en = element.textContent;
    element.textContent = locale === 'zh-HK' ? element.dataset.zh : element.dataset.en;
  }
  for (const element of root.querySelectorAll('[data-zh-aria]')) {
    if (!Object.hasOwn(element.dataset, 'enAria')) element.dataset.enAria = element.getAttribute('aria-label');
    element.setAttribute('aria-label', locale === 'zh-HK' ? element.dataset.zhAria : element.dataset.enAria);
  }
}

export function displayName(record, locale) {
  return locale === 'zh-HK' ? (chineseNames[record.id] ?? record.name) : record.name;
}
