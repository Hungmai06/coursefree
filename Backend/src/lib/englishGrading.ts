export function examPercent(earned: number, maximum: number) {
  return maximum > 0 ? Math.round(((100 * earned) / maximum) * 100) / 100 : 0;
}

export function matchesAnswer(value: string, option: string | null, accepted: string[]) {
  if (option) return value.trim() === option;
  const normalized = normalizeFillBlank(value);
  return Boolean(normalized && accepted.some((answer) => normalizeFillBlank(answer) === normalized));
}

export function normalizeFillBlank(val: string): string {
  let s = String(val || '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.?!]+$/g, '')
    .trim();

  // For time H:MM normalize leading 0 in hour (e.g. 07:30 -> 7:30)
  if (/^0\d:\d{2}$/.test(s)) {
    s = s.slice(1);
  }
  return s;
}
