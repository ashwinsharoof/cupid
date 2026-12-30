export interface LocalTimeStatus {
  timeZone: string;
  localTime: string;
  hour24: number;
  offsetDiffLabel: string;
  isAwakeNow: boolean;
  availabilityLabel: 'Awake now' | 'Evening unwind' | 'Likely asleep';
  overlapWindow: string;
}

const CITY_TZ_MAP: Record<string, string> = {
  mumbai: 'Asia/Kolkata',
  bengaluru: 'Asia/Kolkata',
  bangalore: 'Asia/Kolkata',
  'new delhi': 'Asia/Kolkata',
  delhi: 'Asia/Kolkata',
  kochi: 'Asia/Kolkata',
  goa: 'Asia/Kolkata',
  jaipur: 'Asia/Kolkata',
  hyderabad: 'Asia/Kolkata',
  chennai: 'Asia/Kolkata',
  pune: 'Asia/Kolkata',
  tokyo: 'Asia/Tokyo',
  kyoto: 'Asia/Tokyo',
  osaka: 'Asia/Tokyo',
  seoul: 'Asia/Seoul',
  dubai: 'Asia/Dubai',
  singapore: 'Asia/Singapore',
  bangkok: 'Asia/Bangkok',
  madrid: 'Europe/Madrid',
  barcelona: 'Europe/Madrid',
  paris: 'Europe/Paris',
  lisbon: 'Europe/Lisbon',
  milan: 'Europe/Rome',
  rome: 'Europe/Rome',
  london: 'Europe/London',
  berlin: 'Europe/Berlin',
  amsterdam: 'Europe/Amsterdam',
  'são paulo': 'America/Sao_Paulo',
  'sao paulo': 'America/Sao_Paulo',
  rio: 'America/Sao_Paulo',
  toronto: 'America/Toronto',
  'new york': 'America/New_York',
  'los angeles': 'America/Los_Angeles',
  'san francisco': 'America/Los_Angeles',
  'cape town': 'Africa/Johannesburg',
  melbourne: 'Australia/Melbourne',
  sydney: 'Australia/Sydney',
};

const COUNTRY_TZ_MAP: Record<string, string> = {
  india: 'Asia/Kolkata',
  japan: 'Asia/Tokyo',
  'south korea': 'Asia/Seoul',
  'united arab emirates': 'Asia/Dubai',
  spain: 'Europe/Madrid',
  france: 'Europe/Paris',
  portugal: 'Europe/Lisbon',
  italy: 'Europe/Rome',
  germany: 'Europe/Berlin',
  uk: 'Europe/London',
  'united kingdom': 'Europe/London',
  brazil: 'America/Sao_Paulo',
  canada: 'America/Toronto',
  'united states': 'America/New_York',
  usa: 'America/New_York',
  'south africa': 'Africa/Johannesburg',
  australia: 'Australia/Sydney',
  singapore: 'Asia/Singapore',
};

export function resolveTimeZone(
  city?: string,
  country?: string,
  explicitTz?: string,
): string {
  if (explicitTz) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: explicitTz });
      return explicitTz;
    } catch {
      // Fallback to city/country lookup
    }
  }
  const cKey = (city || '').trim().toLowerCase();
  if (cKey && CITY_TZ_MAP[cKey]) return CITY_TZ_MAP[cKey];
  const coKey = (country || '').trim().toLowerCase();
  if (coKey && COUNTRY_TZ_MAP[coKey]) return COUNTRY_TZ_MAP[coKey];
  return 'Asia/Kolkata';
}

function getTzOffsetMinutes(timeZone: string, date: Date): number {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(date);
    const lookup = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value || '0');
    const hour = lookup('hour') % 24;
    const asUtc = Date.UTC(
      lookup('year'),
      lookup('month') - 1,
      lookup('day'),
      hour,
      lookup('minute'),
      lookup('second'),
    );
    return Math.round((asUtc - date.getTime()) / 60000);
  } catch {
    return 0;
  }
}

export function formatHourCompact(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

export function getLocalTimeStatus(
  partnerCity?: string,
  partnerCountry?: string,
  partnerTimeZone?: string,
  userCity?: string,
  userCountry?: string,
  userTimeZone?: string,
): LocalTimeStatus {
  const now = new Date();
  const tz = resolveTimeZone(partnerCity, partnerCountry, partnerTimeZone);
  const myTz = resolveTimeZone(
    userCity,
    userCountry,
    userTimeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
  );

  let localTime = '—';
  let hour24 = 12;
  try {
    localTime = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(now);
    const hStr = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      hour12: false,
    }).format(now);
    hour24 = Number(hStr) % 24;
  } catch {
    localTime = '12:00 PM';
  }

  const diffMin = getTzOffsetMinutes(tz, now) - getTzOffsetMinutes(myTz, now);
  const diffHours = Math.round((diffMin / 60) * 2) / 2;
  const offsetDiffLabel =
    diffHours === 0
      ? 'Same time'
      : diffHours > 0
        ? `+${diffHours}h`
        : `${diffHours}h`;

  const isAwakeNow = hour24 >= 8 && hour24 < 23;
  const availabilityLabel: LocalTimeStatus['availabilityLabel'] =
    hour24 >= 8 && hour24 < 21
      ? 'Awake now'
      : hour24 >= 21 && hour24 < 23
        ? 'Evening unwind'
        : 'Likely asleep';

  // Compute prime overlap window (both between 9 AM and 11 PM)
  const overlapUserHours: number[] = [];
  for (let uHour = 0; uHour < 24; uHour++) {
    const pHour = ((uHour + Math.round(diffHours)) % 24 + 24) % 24;
    if (uHour >= 9 && uHour <= 22 && pHour >= 9 && pHour <= 22) {
      overlapUserHours.push(uHour);
    }
  }
  const overlapWindow =
    diffHours === 0
      ? 'Full day overlap'
      : overlapUserHours.length >= 2
        ? `Best chat ${formatHourCompact(overlapUserHours[0])}–${formatHourCompact((overlapUserHours[overlapUserHours.length - 1] + 1) % 24)}`
        : 'Async friendly';

  return {
    timeZone: tz,
    localTime,
    hour24,
    offsetDiffLabel,
    isAwakeNow,
    availabilityLabel,
    overlapWindow,
  };
}

export function formatTripDates(start?: string, end?: string): string {
  if (!start) return '';
  const fmt = (raw: string) => {
    const parsed = new Date(`${raw}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return raw;
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(parsed);
  };
  return end ? `${fmt(start)} – ${fmt(end)}` : `From ${fmt(start)}`;
}
