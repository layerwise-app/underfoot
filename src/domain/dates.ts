import { shelter, type ShelterConfig, type Weekday } from '../shelter.config';

/** Dates here are plain text in the shelter's own time: `2026-05-14`. */

type Parts = { date: string; time: string };

export function localParts(at: Date, timeZone = shelter.timeZone): Parts {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value])
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`
  };
}

export const localDate = (at: Date) => localParts(at).date;

export function addDays(date: string, days: number): string {
  const at = new Date(`${date}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

export function weekday(date: string): Weekday {
  return new Date(`${date}T12:00:00Z`).getUTCDay() as Weekday;
}

/** The moment a local date and time happens. */
export function zonedToUtc(
  date: string,
  time: string,
  timeZone = shelter.timeZone
): Date {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  let guess = wanted;
  for (let i = 0; i < 3; i++) {
    const seen = localParts(new Date(guess), timeZone);
    const off = wanted - Date.parse(`${seen.date}T${seen.time}:00Z`);
    if (off === 0) break;
    guess += off;
  }
  return new Date(guess);
}

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options });
const LONG = format({ month: 'long', day: 'numeric', year: 'numeric' });
const FULL = format({
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric'
});
const SHORT = format({ weekday: 'short', month: 'short', day: 'numeric' });
const DAY = format({ weekday: 'long' });

const noon = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00Z`);
/** May 14, 2026 */
export const longDate = (date: string) => LONG.format(noon(date));
/** The shelter's own calendar day for a moment, never the UTC one. */
export const dayOf = (at: number | Date) => longDate(localDate(new Date(at)));
/** Thursday, May 14, 2026 */
export const fullDate = (date: string) => FULL.format(noon(date));
/** Thu, May 14 */
export const shortDate = (date: string) => SHORT.format(noon(date));
export const dayName = (date: string) => DAY.format(noon(date));

export const toMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** 7 AM, 7:30 AM */
export function clock(time: string | number): string {
  const minutes = typeof time === 'number' ? time : toMinutes(time);
  const hour = Math.floor(minutes / 60) % 24;
  const rest = minutes % 60;
  return `${hour % 12 || 12}${rest ? `:${String(rest).padStart(2, '0')}` : ''} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Thursday, May 14, 2026, at 11:30 AM */
export const slotLabel = (slot: string) =>
  `${fullDate(slot)}, at ${clock(slot.slice(11))}`;

export function hoursOn(date: string, config: ShelterConfig = shelter) {
  if (config.closedDates.includes(date)) return null;
  return config.hours[weekday(date)] ?? null;
}

/** Every visit time from now on, whether it is taken or not. */
export function visitSlots(now: Date, config: ShelterConfig = shelter): string[] {
  const { minutes, daysAhead, noticeHours } = config.visits;
  const earliest = localParts(
    new Date(now.getTime() + noticeHours * 3_600_000),
    config.timeZone
  );
  const first = `${earliest.date}T${earliest.time}`;
  const today = localParts(now, config.timeZone).date;
  const slots: string[] = [];
  for (let i = 0; i <= daysAhead; i++) {
    const date = addDays(today, i);
    const hours = hoursOn(date, config);
    if (!hours) continue;
    for (
      let at = toMinutes(hours.open);
      at + minutes <= toMinutes(hours.close);
      at += minutes
    ) {
      const slot = `${date}T${toTime(at)}`;
      if (slot >= first) slots.push(slot);
    }
  }
  return slots;
}

/** `short` is for narrow phones, where it has to stay on 1 line. */
export type OpenLabel = { long: string; short: string };

/** What the door says right now. */
export function openNow(now: Date, config: ShelterConfig = shelter): OpenLabel {
  const { date, time } = localParts(now, config.timeZone);
  const hours = hoursOn(date, config);
  if (hours && time < hours.open) return { long: `Opens today at ${clock(hours.open)}`, short: `Opens at ${clock(hours.open)}` };
  if (hours && time < hours.close) return { long: `Open today until ${clock(hours.close)}`, short: `Open until ${clock(hours.close)}` };
  for (let i = 1; i < 14; i++) {
    const next = addDays(date, i);
    const then = hoursOn(next, config);
    if (then)
      return {
        long: `Closed now. Opens ${i === 1 ? 'tomorrow' : dayName(next)} at ${clock(then.open)}`,
        short: `Opens ${dayName(next).slice(0, 3)}, ${clock(then.open)}`
      };
  }
  return { long: 'Closed', short: 'Closed' };
}

export function ageLabel(bornOn: string, today: string): string {
  const [by, bm, bd] = bornOn.split('-').map(Number) as [number, number, number];
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  let months = (y - by) * 12 + (m - bm);
  if (d < bd) months--;
  if (months >= 12) {
    const years = Math.floor(months / 12);
    return years === 1 ? '1 year' : `${years} years`;
  }
  const weeks = Math.floor(
    (Date.parse(`${today}T00:00Z`) - Date.parse(`${bornOn}T00:00Z`)) / 604_800_000
  );
  if (weeks < 16) return weeks === 1 ? '1 week' : `${Math.max(0, weeks)} weeks`;
  return `${months} months`;
}

export const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to.slice(0, 10)}T00:00Z`) -
      Date.parse(`${from.slice(0, 10)}T00:00Z`)) /
      86_400_000
  );

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
