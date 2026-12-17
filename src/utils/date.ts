export const DAY_MS = 24 * 60 * 60 * 1000;

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const SHORT_MONTHS = MONTHS.map((m) => m.slice(0, 3));
export const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function startOfDay(d: Date | number) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function endOfDay(d: Date | number) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

export function addDays(d: Date | number, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Monday-based start of the week. */
export function startOfWeek(d: Date | number) {
  const x = startOfDay(d);
  const day = (x.getDay() + 6) % 7; // Mon=0 … Sun=6
  return addDays(x, -day);
}

export function isSameDay(a: Date | number, b: Date | number) {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

export function formatTime(d: Date | number) {
  const x = new Date(d);
  let h = x.getHours();
  const m = x.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function formatShortDate(d: Date | number) {
  const x = new Date(d);
  return `${SHORT_MONTHS[x.getMonth()]} ${x.getDate()}, ${x.getFullYear()}`;
}

/** "Thursday, December 17" */
export function formatLongDate(d: Date | number = Date.now()) {
  const x = new Date(d);
  const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][x.getDay()];
  return `${weekday}, ${MONTHS[x.getMonth()]} ${x.getDate()}`;
}

/** "Today", "Tomorrow", "Yesterday" or "Apr 22". */
export function relativeDay(d: Date | number) {
  const today = startOfDay(Date.now());
  const diff = Math.round((startOfDay(d).getTime() - today.getTime()) / DAY_MS);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  const x = new Date(d);
  return `${SHORT_MONTHS[x.getMonth()]} ${x.getDate()}`;
}

export function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatDuration(mins: number) {
  if (mins < 60) return `${mins} mins`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hs = `${h} hour${h > 1 ? 's' : ''}`;
  return m ? `${hs} ${m} mins` : hs;
}
