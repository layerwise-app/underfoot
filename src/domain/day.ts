import { clock, plural } from './dates';
import type { DayKind, DayPart } from './types';

/** The line runs from 6 AM to 10 PM. */
export const DAY_START = 6 * 60;
export const DAY_END = 22 * 60;

export type MyDay = { up: number; leave: number; back: number; bed: number };
export const USUAL_DAY: MyDay = { up: 420, leave: 510, back: 1050, bed: 1320 };

export const KIND_LABEL: Record<DayKind, string> = {
  walk: 'Walk',
  meal: 'Food',
  meds: 'Medicine',
  play: 'Play',
  nap: 'Nap',
  people: 'Company',
  bark: 'Noise'
};

export type Clash = { at: number; size: 'big' | 'small'; text: string };

/** Keeps the 4 times in order, at least 15 minutes apart. */
export function tidyDay(day: MyDay): MyDay {
  const up = Math.max(DAY_START - 60, Math.min(day.up, DAY_END - 60));
  const leave = Math.max(up, Math.min(day.leave, DAY_END - 45));
  const back = Math.max(leave, Math.min(day.back, DAY_END));
  const bed = Math.max(back, up + 60, Math.min(day.bed, DAY_END));
  return { up, leave, back, bed };
}

const NEEDS_YOU: ReadonlySet<DayKind> = new Set(['walk', 'meal', 'meds', 'play']);

/** Where the animal's day and yours don't fit, in plain words. */
export function compareDays(
  animal: { name: string; count?: number; aloneHours: number; day: DayPart[] },
  mine: MyDay
): Clash[] {
  const { name } = animal;
  const many = (animal.count ?? 1) > 1;
  const clashes: Clash[] = [];
  const gone = mine.back - mine.leave;
  const hours = Math.round((gone / 60) * 2) / 2;

  if (gone > animal.aloneHours * 60)
    clashes.push({
      at: mine.leave,
      size: 'big',
      text: `You’re gone ${plural(hours, 'hour')}. ${name} ${many ? 'do' : 'does'} ${animal.aloneHours}. Somebody has to come by in between.`
    });

  for (const part of animal.day) {
    const what = part.label.replace(/[.!?]?\s.*$/s, (tail) => tail);
    if (NEEDS_YOU.has(part.kind)) {
      if (part.start < mine.up) {
        const early = mine.up - part.start;
        clashes.push({
          at: part.start,
          size: early > 60 ? 'big' : 'small',
          text: `${name} ${many ? 'start' : 'starts'} at ${clock(part.start)} (${KIND_LABEL[part.kind].toLowerCase()}). You get up at ${clock(mine.up)}. ${early > 60 ? 'That won’t hold.' : 'You’ll be up earlier now.'}`
        });
        continue;
      }
      if (part.start >= mine.leave && part.start < mine.back) {
        const wait = Math.min(part.start - mine.leave, mine.back - part.start);
        const easy = part.kind === 'play' || wait <= 60;
        clashes.push({
          at: part.start,
          size: easy ? 'small' : 'big',
          text: clashText(part, name, mine, wait, easy)
        });
        continue;
      }
      if (part.start >= mine.bed)
        clashes.push({
          at: part.start,
          size: 'small',
          text: `${KIND_LABEL[part.kind]} at ${clock(part.start)}. You’re in bed by ${clock(mine.bed)}, so do it on the way.`
        });
    } else if (part.kind === 'bark' && part.start >= mine.leave && part.start < mine.back) {
      clashes.push({
        at: part.start,
        size: 'small',
        text: `Noise at ${clock(part.start)}: ${lower(what)}. You won’t hear it. The neighbors will.`
      });
    }
  }
  return clashes.sort((a, b) => a.at - b.at || (a.size === 'big' ? -1 : 1));
}

const lower = (text: string) =>
  (/^[A-Z][a-z]+ (Bay|Lou)\b/.test(text) ? text : text[0]!.toLowerCase() + text.slice(1)).replace(/\.$/, '');

function clashText(part: DayPart, name: string, mine: MyDay, wait: number, easy: boolean) {
  const at = clock(part.start);
  if (easy && part.kind !== 'play') {
    const before = part.start - mine.leave <= mine.back - part.start;
    return before
      ? `${KIND_LABEL[part.kind]} at ${at} can move up ${wait || 15} minutes, before you leave.`
      : `${KIND_LABEL[part.kind]} at ${at} waits until you’re back at ${clock(mine.back)}. ${name} will mention it.`;
  }
  switch (part.kind) {
    case 'walk':
      return `${name} goes out at ${at}. You’re out too, in the wrong place. You need a walker or a neighbor.`;
    case 'meds':
      return `Medicine at ${at}, and nobody is home. This has to be on time, so plan a person for it.`;
    case 'meal':
      return `Food at ${at}. An automatic feeder can do this. It’s about $40.`;
    default:
      return `Play at ${at} moves to the evening. Expect twice as much of it.`;
  }
}
