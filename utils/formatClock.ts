/** Local clock time as HH:MM, prefixed with a short weekday when not today. */
export function formatClock(ms: number, now: number): string {
  const d = new Date(ms);
  const hhmm = `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  if (d.toDateString() === new Date(now).toDateString()) return hhmm;
  return `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${hhmm}`;
}
