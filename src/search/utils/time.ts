// Utilities for time parsing and formatting

// Known timezone to fixed offset map (WIB/WITA/WIT)
const tzToOffset: Record<string, string> = {
  WIB: '+07:00',
  WITA: '+08:00',
  WIT: '+09:00',
  'Asia/Jakarta': '+07:00',
  'Asia/Makassar': '+08:00',
  'Asia/Jayapura': '+09:00',
};

export function timezoneToOffset(tz?: string): string | undefined {
  if (!tz) return undefined;
  return tzToOffset[tz];
}

// Ensure ISO string has colon in offset, e.g., +0700 -> +07:00
export function normalizeIsoOffset(iso: string): string {
  // If already has colon in timezone, return as is
  if (/([+-]\d{2}:\d{2}|Z)$/.test(iso)) return iso;
  // If matches +HHmm or -HHmm at end
  const m = iso.match(/([+-])(\d{2})(\d{2})$/);
  if (m) {
    const [, sign, hh, mm] = m;
    return iso.replace(/([+-]\d{2})(\d{2})$/, `${sign}${hh}:${mm}`);
  }
  return iso;
}

// Add offset if missing using provided offset
export function withOffset(
  isoLocal: string,
  offset: string | undefined,
): string {
  if (/([+-]\d{2}:\d{2}|Z)$/.test(isoLocal)) return isoLocal;
  if (!offset) return isoLocal + '+00:00';
  return `${isoLocal}${offset}`;
}

export function toEpochSeconds(iso: string): number {
  const d = new Date(iso);
  return Math.floor(d.getTime() / 1000);
}

export function minutesBetween(startIso: string, endIso: string): number {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  return Math.max(0, Math.round(ms / 60000));
}

export function formatDuration(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const parts = [] as string[];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  return parts.length ? parts.join(' ') : '0m';
}

export function parseTimeRange(
  range?: string,
): { start: number; end: number } | undefined {
  if (!range) return undefined;
  const m = range.match(/^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/);
  if (!m) return undefined;
  const [, sh, sm, eh, em] = m.map(Number) as unknown as number[];
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  return { start, end };
}

export function timeOfDayMinutes(iso: string): number {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}
