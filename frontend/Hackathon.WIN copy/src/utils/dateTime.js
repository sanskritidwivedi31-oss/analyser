/**
 * Business Date, Time & Timezone Management Utilities.
 *
 * Defaults to Asia/Kolkata while storing canonical UTC timestamps for
 * backend synchronization and formatting dates in DD/MM/YYYY.
 */

export const DEFAULT_BUSINESS_TIMEZONE = 'Asia/Kolkata';

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidYmdDate(dateStr) {
  if (typeof dateStr !== 'string' || !YMD_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidTimeHm(timeStr) {
  return typeof timeStr === 'string' && HM_RE.test(timeStr);
}

export function getCurrentLocalDateAndTime(timezone = DEFAULT_BUSINESS_TIMEZONE) {
  const now = new Date();
  try {
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);

    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const getPart = (parts, type) => parts.find((p) => p.type === type)?.value || '00';
    const dateYmd = `${getPart(dateParts, 'year')}-${getPart(dateParts, 'month')}-${getPart(dateParts, 'day')}`;
    let hour = getPart(timeParts, 'hour');
    if (hour === '24') hour = '00';
    const timeHm = `${hour}:${getPart(timeParts, 'minute')}`;

    return { dateYmd, timeHm, timezone };
  } catch {
    const yy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    return {
      dateYmd: `${yy}-${mm}-${dd}`,
      timeHm: `${hh}:${min}`,
      timezone: DEFAULT_BUSINESS_TIMEZONE,
    };
  }
}

function getTimezoneOffsetMinutes(timezone = DEFAULT_BUSINESS_TIMEZONE, refDate = new Date()) {
  if (timezone === 'Asia/Kolkata') return 330; // Fixed UTC+05:30 (no DST)
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'shortOffset',
    }).formatToParts(refDate);
    const tzName = parts.find((p) => p.type === 'timeZoneName')?.value || 'GMT+05:30';
    const match = tzName.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!match) return 330;
    const sign = match[1] === '-' ? -1 : 1;
    const hrs = Number(match[2]);
    const mins = Number(match[3] || 0);
    return sign * (hrs * 60 + mins);
  } catch {
    return 330;
  }
}

export function toUtcIsoString(dateYmd, timeHm = '00:00', timezone = DEFAULT_BUSINESS_TIMEZONE) {
  if (!isValidYmdDate(dateYmd)) return null;
  const safeTime = isValidTimeHm(timeHm) ? timeHm : '00:00';
  const [y, m, d] = dateYmd.split('-').map(Number);
  const [hh, mm] = safeTime.split(':').map(Number);

  const localAsUtcMs = Date.UTC(y, m - 1, d, hh, mm, 0);
  const offsetMinutes = getTimezoneOffsetMinutes(timezone, new Date(localAsUtcMs));
  return new Date(localAsUtcMs - offsetMinutes * 60000).toISOString();
}

export function formatDisplayDateDmy(dateYmd) {
  if (!isValidYmdDate(dateYmd)) return dateYmd || '—';
  const [y, m, d] = dateYmd.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDisplayTime12h(timeHm) {
  if (!isValidTimeHm(timeHm)) return '12:00 PM';
  const [hStr, mStr] = timeHm.split(':');
  const h24 = Number(hStr);
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

export function getShortTzLabel(timezone = DEFAULT_BUSINESS_TIMEZONE) {
  if (timezone === 'Asia/Kolkata') return 'IST';
  return timezone;
}
