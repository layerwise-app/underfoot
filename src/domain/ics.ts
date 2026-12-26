import { shelter } from '../shelter.config';
import { zonedToUtc } from './dates';

const stamp = (at: Date) => at.toISOString().replace(/[-:]|\.\d{3}/g, '');
const escape = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Lines longer than 75 bytes are folded, as RFC 5545 asks. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 60) {
    out.push(rest.slice(0, 60));
    rest = ` ${rest.slice(60)}`;
  }
  return [...out, rest].join('\r\n');
}

export function shiftCalendar(
  shift: { id: string; date: string; name: string; what: string; start: string; end: string },
  now: Date
): string {
  const { street, city, state, zip, phone } = shelter.contact;
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      `PRODID:-//${shelter.name}//Shifts//EN`,
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${shift.id}@${shelter.name.toLowerCase()}`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(zonedToUtc(shift.date, shift.start))}`,
      `DTEND:${stamp(zonedToUtc(shift.date, shift.end))}`,
      `SUMMARY:${escape(`${shift.name} at ${shelter.name}`)}`,
      `DESCRIPTION:${escape(`${shift.what}\nCan’t come? Call ${phone}.`)}`,
      `LOCATION:${escape(`${street}, ${city}, ${state} ${zip}`)}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  );
}
