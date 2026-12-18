/**
 * Time-zone maths for the daily reminder, with no dependencies: the phone stores its IANA time zone
 * (for example "Asia/Kolkata") and the chosen hour and minute; the server works out the next moment
 * that wall-clock time happens in that zone, in UTC milliseconds.
 */

type Parts = { y: number; m: number; d: number; h: number; min: number };

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let f = formatters.get(timeZone);
  if (!f) {
    // Throws a RangeError for an unknown time zone, which callers treat as "can't schedule".
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Wall-clock date and time in `timeZone` at the UTC instant `ms`. */
export function localParts(timeZone: string, ms: number): Parts {
  const p: Record<string, number> = {};
  for (const { type, value } of formatter(timeZone).formatToParts(new Date(ms))) {
    if (type !== 'literal') p[type] = Number(value);
  }
  return { y: p.year, m: p.month, d: p.day, h: p.hour === 24 ? 0 : p.hour, min: p.minute };
}

export const isValidTimeZone = (timeZone: string) => {
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
};

/** The zone's offset from UTC at instant `ms`, in milliseconds (India: +5h30). */
function offset(timeZone: string, ms: number) {
  const p = localParts(timeZone, ms);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
  return asUtc - (ms - (ms % 60000));
}

/** The UTC instant of wall-clock y-m-d h:min in `timeZone` (DST gaps move forward, overlaps take the first). */
function instant(timeZone: string, y: number, m: number, d: number, h: number, min: number) {
  const guess = Date.UTC(y, m - 1, d, h, min);
  let t = guess - offset(timeZone, guess);
  t = guess - offset(timeZone, t); // second pass settles DST edges
  return t;
}

/** The next time strictly after `after` when it is hour:minute in `timeZone`. */
export function nextSendAt(timeZone: string, hour: number, minute: number, after: number) {
  const p = localParts(timeZone, after);
  for (let add = 0; add < 3; add++) {
    const t = instant(timeZone, p.y, p.m, p.d + add, hour, minute);
    if (t > after) return t;
  }
  throw new Error('no next send time');
}

/** "2026-12-18": the reminder's local day, so it's sent at most once a day. */
export function localDay(timeZone: string, ms: number) {
  const p = localParts(timeZone, ms);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

/**
 * "2026-12-18T08:30": the day (in `timeZone`) of the reminder due at `dueAt`, with its time. One
 * reminder is sent per slot, so a retry never repeats it but a new time still sends the same day.
 */
export function slotKey(timeZone: string, hour: number, minute: number, dueAt: number) {
  return `${localDay(timeZone, dueAt)}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
