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
    maximumFractionDigits: 0
  });
  return `HK$${amount}`;
}

export function displayName(record, locale) {
  return locale === 'zh-HK' ? (chineseNames[record.id] ?? record.name) : record.name;
}
