import type { Answer, DayKind, DayPart, FitRule, Species, Status } from './types';
import { DAY_KINDS } from './types';

/** Reads 1 animal from a plain text file in /sample. README explains it. */

export type AnimalFile = {
  slug: string;
  name: string;
  count: number;
  species: Species;
  breed: string;
  sex: string;
  /** Days before today. */
  ageDays: number;
  weight: string;
  shoulderIn: number;
  standsCm: number;
  faces: string;
  status: Status;
  arrivedDays: number;
  wentDays: number;
  energy: number;
  aloneHours: number;
  fit: FitRule;
  feeDollars: number;
  resident: boolean;
  line: string;
  wentTo: string;
  alts: string[];
  story: string;
  day: DayPart[];
};

export class AnimalFileError extends Error {}

const DAYS: Record<string, number> = { day: 1, week: 7, month: 30.44, year: 365.25 };

function readSpan(text: string): number {
  const match = /^(\d+(?:\.\d+)?)\s*(day|week|month|year)s?\b/.exec(text.trim());
  if (!match) throw new Error(`"${text}" should look like "5 years" or "10 weeks"`);
  return Math.round(Number(match[1]) * DAYS[match[2]!]!);
}

function readClock(text: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59)
    throw new Error(`"${text}" should be a time such as 7:30 or 17:00`);
  return Number(match[1]) * 60 + Number(match[2]);
}

const splitWhy = (text: string): [string, string] => {
  const at = text.indexOf(' - ');
  return at < 0 ? [text.trim(), ''] : [text.slice(0, at).trim(), text.slice(at + 3).trim()];
};

function oneOf<T extends string>(key: string, value: string, allowed: readonly T[]): T {
  if (!allowed.includes(value as T))
    throw new Error(`${key} is "${value}". Use: ${allowed.join(', ')}`);
  return value as T;
}

const NUMBER = (key: string, text: string | undefined, fallback?: number) => {
  if (text === undefined && fallback !== undefined) return fallback;
  const value = Number.parseFloat(text ?? '');
  if (!Number.isFinite(value)) throw new Error(`${key} needs a number`);
  return value;
};

/** People type straight quotes. Pages show curly ones. */
const curly = (text: string) =>
  text
    .replace(/(\p{L})'(?=\p{L})/gu, '$1’')
    .replace(/(^|[\s(])"/gm, '$1“')
    .replace(/"/g, '”');

export function readAnimalFile(slug: string, source: string): AnimalFile {
  try {
    return read(slug, curly(source.replace(/\r\n?/g, '\n')));
  } catch (error) {
    throw new AnimalFileError(
      `sample/${slug}.md: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

function read(slug: string, source: string): AnimalFile {
  const parts = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(source);
  if (!parts) throw new Error('the facts go between 2 lines of ---');
  const facts = new Map<string, string>();
  const alts: string[] = [];
  for (const line of parts[1]!.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const at = line.indexOf(':');
    if (at < 0) throw new Error(`"${line}" needs a colon`);
    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim();
    if (key === 'photo') alts.push(value);
    else facts.set(key, value);
  }
  const need = (key: string) => {
    const value = facts.get(key);
    if (!value) throw new Error(`"${key}:" is missing`);
    return value;
  };
  const answer = (key: string): [Answer, string] => {
    const [value, why] = splitWhy(facts.get(key) ?? 'ask - Ask us.');
    return [oneOf(key, value, ['yes', 'ask', 'no'] as const), why];
  };

  const home = facts.has('went');
  const [story = '', dayText = ''] = parts[2]!.split(/^## A day\s*$/m);
  const day = dayText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line): DayPart => {
      const match = /^([\d:]+)-([\d:]+)\s+(\w+):\s*(.+)$/.exec(line);
      if (!match) throw new Error(`"${line}" should look like "7:00-7:30 walk: Around the block"`);
      const start = readClock(match[1]!);
      const end = readClock(match[2]!);
      if (end <= start) throw new Error(`"${line}" ends before it starts`);
      return {
        start,
        end,
        kind: oneOf('A day', match[3]!, DAY_KINDS) as DayKind,
        label: match[4]!
      };
    })
    .sort((a, b) => a.start - b.start);

  const [kids, kidsWhy] = splitWhy(facts.get('kids') ?? 'any - Good with all ages.');
  const [dogs, dogsWhy] = answer('dogs');
  const [cats, catsWhy] = answer('cats');
  const kidsMatch = /^(\d+)\+$/.exec(kids);
  if (!kidsMatch && kids !== 'any' && kids !== 'no')
    throw new Error(`kids is "${kids}". Use: any, no, or an age such as 8+`);

  return {
    slug,
    name: need('name'),
    count: NUMBER('count', facts.get('count'), 1),
    species: oneOf('species', need('species'), ['dog', 'cat', 'rabbit', 'goat'] as const),
    breed: need('breed'),
    sex: facts.get('sex') ?? '',
    ageDays: home && !facts.has('age') ? 1500 : readSpan(need('age')),
    weight: facts.get('weight') ?? '',
    shoulderIn: Math.round(NUMBER('shoulder', facts.get('shoulder'), 0)),
    standsCm: Math.round(NUMBER('stands', facts.get('stands'), 0)),
    faces: oneOf('faces', facts.get('faces') ?? 'right', ['left', 'right', 'front'] as const),
    status: home
      ? 'adopted'
      : oneOf('status', facts.get('status') ?? 'available', [
          'available',
          'hold',
          'foster',
          'notready'
        ] as const),
    arrivedDays: home && !facts.has('arrived') ? readSpan(need('went')) + 40 : readSpan(need('arrived')),
    wentDays: home ? readSpan(need('went')) : 0,
    energy: Math.min(3, Math.max(1, NUMBER('energy', facts.get('energy'), 2))),
    aloneHours: NUMBER('alone', facts.get('alone'), 6),
    fit: {
      kidsFrom: kids === 'no' ? null : kidsMatch ? Number(kidsMatch[1]) : 0,
      kidsWhy,
      dogs,
      dogsWhy,
      cats,
      catsWhy,
      yard: oneOf('yard', facts.get('yard') ?? 'no', ['needed', 'nice', 'no'] as const),
      experience: facts.get('experience') === 'yes'
    },
    feeDollars: NUMBER('fee', facts.get('fee'), 0),
    resident: facts.get('resident') === 'yes',
    line: facts.get('line') ?? '',
    wentTo: facts.get('to') ?? '',
    alts,
    story: story.trim(),
    day
  };
}
