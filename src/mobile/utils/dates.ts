// Local calendar date (toISOString would shift to UTC and can land on the previous day)
export const toLocalISO = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const todayISO = (): string => toLocalISO(new Date());

export const shiftISO = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalISO(d);
};

export const formatDisplayDate = (iso: string, withYear = true): string => {
  const parsed = new Date(`${iso}T00:00:00`);
  if (isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-GB', withYear
    ? { day: 'numeric', month: 'short', year: 'numeric' }
    : { day: 'numeric', month: 'short' });
};
