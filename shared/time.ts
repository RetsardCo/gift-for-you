import { PRODUCT_LIMITS } from './types';

export const COMMON_TIMEZONES = [
  'Asia/Manila',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Australia/Sydney',
  'Pacific/Auckland',
  'UTC',
] as const;

/**
 * Validates an IANA timezone string using Intl.DateTimeFormat.
 */
export function isValidTimeZone(tz: string): boolean {
  if (!tz || tz.length > 80) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const PH_TIME_ZONE = 'Asia/Manila';

export function detectBrowserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && isValidTimeZone(tz) ? tz : PH_TIME_ZONE;
  } catch {
    return PH_TIME_ZONE;
  }
}

/**
 * Computes the UTC offset in milliseconds for a given UTC instant in a target IANA timezone.
 */
function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(new Date(utcMs));
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }

  const asUtc = Date.UTC(
    map.year,
    (map.month ?? 1) - 1,
    map.day ?? 1,
    map.hour === 24 ? 0 : map.hour ?? 0,
    map.minute ?? 0,
    map.second ?? 0
  );

  return asUtc - utcMs;
}

/**
 * Converts a local wall-clock date ("YYYY-MM-DD") and time ("HH:MM") in an IANA timezone
 * into a canonical UTC ISO-8601 string.
 * Uses iterative refinement to deterministically resolve DST transitions.
 */
export function localDateTimeToUtcIso(
  localDate: string,
  localTime: string,
  timeZone: string
): string {
  if (!isValidTimeZone(timeZone)) {
    throw new Error(`Invalid IANA timezone: ${timeZone}`);
  }
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(localTime);
  if (!dateMatch || !timeMatch) {
    throw new Error('Invalid local date or time format');
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    throw new Error('Date or time values out of valid calendar range');
  }

  // Verify calendar date doesn't roll over (e.g. Feb 30)
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error('Non-existent calendar date');
  }

  const naiveUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  // Two-pass offset refinement handles DST boundaries accurately
  let offset = getTimeZoneOffsetMs(naiveUtc, timeZone);
  let candidate = naiveUtc - offset;
  const refinedOffset = getTimeZoneOffsetMs(candidate, timeZone);
  if (refinedOffset !== offset) {
    candidate = naiveUtc - refinedOffset;
  }

  return new Date(candidate).toISOString();
}

/**
 * Server-authoritative unlock comparison using UTC milliseconds.
 */
export function isUnlockTimeReached(unlockAtIso: string, serverNowMs: number = Date.now()): boolean {
  const unlockMs = Date.parse(unlockAtIso);
  if (Number.isNaN(unlockMs)) return false;
  return serverNowMs >= unlockMs;
}

/**
 * Resolves calendar Y/M/D/H in a target IANA timezone.
 */
function getCalendarPartsInZone(nowMs: number, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
} {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : PH_TIME_ZONE;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(nowMs));
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = Number(part.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour ?? 0,
  };
}

/**
 * Computes default upcoming December 25 local date string ("YYYY-MM-DD") in Philippine Time (Asia/Manila).
 */
export function getDefaultChristmasDate(
  referenceDate: Date = new Date(),
  timeZone: string = PH_TIME_ZONE
): string {
  const { year, month, day } = getCalendarPartsInZone(referenceDate.getTime(), timeZone);
  const targetYear = month === 12 && day > 25 ? year + 1 : year;
  return `${targetYear}-12-25`;
}

export interface PhilippineChristmasCountdown {
  days: number;
  hours: number;
  isChristmasDay: boolean;
  isChristmasEve: boolean;
  primaryValue: string;
  suffixLabel: string;
  detailLabel: string;
  timeZone: string;
}

/**
 * Computes the exact countdown until December 25, 00:00 Philippine Standard Time (Asia/Manila, UTC+8).
 * Uses whole remaining days (Math.floor) so Dec 20 PHT accurately shows 4 days remaining before Dec 25.
 */
export function getPhilippineChristmasCountdown(
  nowMs: number = Date.now()
): PhilippineChristmasCountdown {
  const { year, month, day } = getCalendarPartsInZone(nowMs, PH_TIME_ZONE);

  if (month === 12 && day === 25) {
    return {
      days: 0,
      hours: 0,
      isChristmasDay: true,
      isChristmasEve: false,
      primaryValue: 'Maligayang Pasko!',
      suffixLabel: '',
      detailLabel: 'December 25 · Philippine Time (PHT)',
      timeZone: PH_TIME_ZONE,
    };
  }

  const targetYear = month === 12 && day > 25 ? year + 1 : year;
  const targetUtcIso = localDateTimeToUtcIso(`${targetYear}-12-25`, '00:00', PH_TIME_ZONE);
  const diffMs = Math.max(0, Date.parse(targetUtcIso) - nowMs);
  const days = Math.floor(diffMs / 86_400_000);
  const hours = Math.floor((diffMs % 86_400_000) / 3_600_000);
  const isChristmasEve = month === 12 && day === 24;

  if (days >= 1) {
    const unit = days === 1 ? 'day' : 'days';
    return {
      days,
      hours,
      isChristmasDay: false,
      isChristmasEve,
      primaryValue: `${days} ${unit}`,
      suffixLabel: 'to Pasko',
      detailLabel: `${days} ${unit}, ${hours}h until Dec 25 (Philippine Time)`,
      timeZone: PH_TIME_ZONE,
    };
  }

  if (hours >= 1) {
    const unit = hours === 1 ? 'hour' : 'hours';
    return {
      days: 0,
      hours,
      isChristmasDay: false,
      isChristmasEve,
      primaryValue: `${hours} ${unit}`,
      suffixLabel: 'to Pasko',
      detailLabel: `${hours} ${unit} until Dec 25 midnight (Philippine Time)`,
      timeZone: PH_TIME_ZONE,
    };
  }

  return {
    days: 0,
    hours: 0,
    isChristmasDay: false,
    isChristmasEve: true,
    primaryValue: 'Almost Pasko!',
    suffixLabel: '',
    detailLabel: 'Less than an hour until Dec 25 (Philippine Time)',
    timeZone: PH_TIME_ZONE,
  };
}

/**
 * Computes retention expiration ISO timestamp.
 */
export function computeGiftExpirationIso(
  status: 'draft' | 'published',
  unlockAtIso: string,
  nowMs: number = Date.now()
): string {
  if (status === 'draft') {
    return new Date(nowMs + PRODUCT_LIMITS.DRAFT_RETENTION_DAYS * 86_400_000).toISOString();
  }
  const unlockMs = Math.max(Date.parse(unlockAtIso), nowMs);
  return new Date(
    unlockMs + PRODUCT_LIMITS.PUBLISHED_RETENTION_DAYS_AFTER_UNLOCK * 86_400_000
  ).toISOString();
}

export interface CountdownParts {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isUnlocked: boolean;
}

/**
 * Pure countdown decomposition based on server-adjusted clock.
 */
export function decomposeCountdown(unlockAtIso: string, adjustedNowMs: number): CountdownParts {
  const targetMs = Date.parse(unlockAtIso);
  const diff = Number.isNaN(targetMs) ? 0 : targetMs - adjustedNowMs;
  if (diff <= 0) {
    return { totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0, isUnlocked: true };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { totalMs: diff, days, hours, minutes, seconds, isUnlocked: false };
}

/**
 * Formats an ISO timestamp for human display in the specified IANA timezone.
 */
export function formatDateInTimeZone(isoString: string, timeZone: string): string {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      weekday: 'short',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

/**
 * Converts a UTC ISO string into local YYYY-MM-DD and HH:MM strings in the given timezone.
 */
export function utcIsoToLocalParts(
  isoString: string,
  timeZone: string
): { localDate: string; localTime: string } {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const date = new Date(isoString);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hh = map.hour === '24' ? '00' : map.hour ?? '09';
  return {
    localDate: `${map.year}-${map.month}-${map.day}`,
    localTime: `${hh}:${map.minute ?? '00'}`,
  };
}
