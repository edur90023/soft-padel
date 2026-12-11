const AR_TIMEZONE = 'America/Argentina/Buenos_Aires';

/**
 * Returns today's date in Argentina (YYYY-MM-DD) regardless of client UTC offset.
 */
export const getArgentinaTodayStr = (): string => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: AR_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
};

/**
 * Returns a Date-like object representing current wall-clock time in Argentina.
 */
export const getArgentinaNow = (): Date => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: AR_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  return new Date(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
};

/**
 * Adds or subtracts calendar days from a YYYY-MM-DD string safely using midday anchor.
 */
export const addDaysToDateStr = (dateStr: string, days: number): string => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().split('T')[0];
};

/**
 * Converts an ISO timestamp to YYYY-MM-DD in Argentina timezone.
 */
export const isoToArgentinaDateStr = (isoStr: string): string => {
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return getArgentinaTodayStr();
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: AR_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
};

/**
 * Validates that a user-supplied URL uses http or https (blocks javascript: / data: injection).
 */
export const isSafeHttpUrl = (url?: string): boolean => {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};
