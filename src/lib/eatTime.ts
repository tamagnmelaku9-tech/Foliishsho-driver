const EAT_TIMEZONE = 'Africa/Addis_Ababa';

/** Returns YYYY-MM-DD in East Africa Time (UTC+3). */
export function getEatDateKey(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: EAT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/** Formats HH:MM:SS in EAT (24-hour). */
export function formatEatClock(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: EAT_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

/** Formats an ISO timestamp cleanly in EAT short time. */
export function formatEatTime(iso?: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: EAT_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
}

/** Formats an ISO timestamp as date + time in EAT. */
export function formatEatDateTime(iso?: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: EAT_TIMEZONE,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
}

/** Returns countdown string HH:MM:SS until next midnight EAT (UTC+3). */
export function getCountdownToMidnightEat(now: Date = new Date()): {
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
} {
  // EAT is permanently UTC+3 with no DST.
  const utcMs = now.getTime();
  const eatOffsetMs = 3 * 60 * 60 * 1000;
  const eatMs = utcMs + eatOffsetMs;
  const msPerDay = 24 * 60 * 60 * 1000;
  const elapsedTodayMs = ((eatMs % msPerDay) + msPerDay) % msPerDay;
  const remainingMs = Math.max(0, msPerDay - elapsedTodayMs);

  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    hours,
    minutes,
    seconds,
    formatted: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
  };
}

/** Returns a human relative time string for station update freshness. */
export function formatRelativeMinutes(iso?: string, now: Date = new Date()): string {
  if (!iso) return 'Recently';
  const diffMs = now.getTime() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins === 0) return 'Just now';
  if (mins === 1) return '1 min ago';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return hrs === 1 ? '1 hr ago' : `${hrs} hr ago`;
}

/** Offset date key helper for realistic sample refill logs. */
export function getEatDateKeyOffset(daysOffset: number): string {
  const date = new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000);
  return getEatDateKey(date);
}
