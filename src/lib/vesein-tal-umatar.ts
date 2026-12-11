export function isVeseinTalUmatarNotice(
  date: Date,
  service: 'mincha' | 'maariv' | 'shacharit'
): boolean {
  const dayOfWeek = date.getDay();
  if (dayOfWeek === 5 && service === 'maariv') return false;
  if (dayOfWeek === 6 && (service === 'shacharit' || service === 'mincha')) return false;

  const month = date.getMonth();
  if (month !== 11 && month !== 0) return false;

  const startYear = date.getFullYear() - (month === 0 ? 1 : 0);
  const nextYear = startYear + 1;
  const nextYearIsLeap = nextYear % 4 === 0 && (nextYear % 100 !== 0 || nextYear % 400 === 0);
  const start = new Date(startYear, 11, nextYearIsLeap ? 5 : 4);
  const end = new Date(start);
  end.setDate(end.getDate() + 30);
  const day = new Date(date.getFullYear(), month, date.getDate());

  if (day.getTime() === start.getTime()) return service === 'maariv';
  if (day.getTime() === end.getTime()) return service !== 'maariv';
  return day > start && day < end;
}
