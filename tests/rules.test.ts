import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '~/domain/csv';
import { dayOf, openNow, slotLabel, visitSlots } from '~/domain/dates';
import { compareDays, tidyDay, USUAL_DAY } from '~/domain/day';
import { dayPath, LINE } from '~/domain/day-line';
import { ADOPT_STEPS, FOSTER_FIELDS, readForm, VOLUNTEER_FIELDS } from '~/domain/forms';
import { shiftCalendar } from '~/domain/ics';
import { match, QUESTIONS, rank, readAnswers, type Answers } from '~/domain/match';
import { sampleAnimals, samplePhotos } from '~/domain/sample';
import { CARD_MM, GUESS_CARD_PX, inches, lifeSize, pxPerCmFromCard } from '~/domain/size';
import { cleanLine, cleanText, donationLink, escapeHtml, safeJson } from '~/domain/text';
import { shelter } from '~/shelter.config';

const animals = sampleAnimals();
const here = animals.filter((animal) => animal.status !== 'adopted');
const by = (slug: string) => animals.find((animal) => animal.slug === slug)!;

describe('true size and life size', () => {
  it('knows a centimeter from a bank card', () => {
    // 856 px for 85.6 mm is 10 px for 1 mm, 100 px for 1 cm.
    expect(pxPerCmFromCard(856)).toBeCloseTo(100);
    expect(GUESS_CARD_PX).toBe(324);
    expect(CARD_MM).toBe(85.6);
  });
  it('shows a face as big as it is', () => {
    const size = lifeSize({ ratio: 0.5, share: 0.4 }, 66, 50);
    expect(size.heightCm).toBeCloseTo(26.4);
    expect(size.height).toBeCloseTo(1320);
    expect(size.width).toBeCloseTo(660);
    expect(inches(66)).toBe(26);
  });
  it('gets bigger in step with the card', () => {
    const at = (card: number) => lifeSize({ ratio: 1, share: 0.4 }, 66, pxPerCmFromCard(card)).height;
    expect(at(648) / at(324)).toBeCloseTo(2);
  });
  it('keeps every breed at a size it can have', () => {
    const range = { dog: [20, 95], cat: [14, 50], rabbit: [15, 45], goat: [80, 125] } as const;
    for (const animal of here) {
      const [low, high] = range[animal.species];
      expect(animal.standsCm, animal.name).toBeGreaterThanOrEqual(low);
      expect(animal.standsCm, animal.name).toBeLessThanOrEqual(high);
      // Ears or a raised head add to the shoulder, but not without end.
      if (animal.species === 'dog') expect(animal.standsCm / (animal.shoulderIn * 2.54), animal.name).toBeLessThan(1.75);
    }
    expect(by('moses').standsCm).toBeGreaterThan(by('gravy').standsCm);
    expect(by('gravy').standsCm).toBeGreaterThan(by('deputy').standsCm);
    expect(by('grandpa-joe').standsCm).toBeGreaterThan(by('zip').standsCm);
  });
});

describe('the sample shelter', () => {
  it('has 34 animals, and 12 who went home', () => {
    expect(here.reduce((sum, animal) => sum + animal.count, 0)).toBe(34);
    expect(here.filter((animal) => animal.species === 'rabbit')).toHaveLength(3);
    expect(here.filter((animal) => animal.species === 'goat')).toHaveLength(1);
    expect(animals.filter((animal) => animal.status === 'adopted')).toHaveLength(12);
  });
  it('has a photo, words for the photo, a story, and a day for everybody', () => {
    for (const animal of animals) {
      const { photos } = samplePhotos(animal.slug);
      expect(photos.length, animal.name).toBeGreaterThan(0);
      expect(animal.alts.length, animal.name).toBe(photos.length);
      if (animal.status !== 'adopted') {
        expect(animal.story.length, animal.name).toBeGreaterThan(100);
        expect(animal.day.length, animal.name).toBeGreaterThan(3);
      }
    }
  });
  it('includes the hard ones', () => {
    expect(by('gravy').ageDays).toBeGreaterThan(12.9 * 365);
    expect(by('cheddar-and-smoke').count).toBe(2);
    expect(by('moses').fit.kidsFrom).toBeNull();
  });
});

describe('who is it for', () => {
  const list = here.map((animal) => ({ ...animal }));
  it('asks 5 questions', () => expect(QUESTIONS).toHaveLength(5));
  it('never drops anybody, and gives everybody a reason, for every answer', () => {
    const combine = (i: number): Answers[] =>
      i === QUESTIONS.length ? [{}] : combine(i + 1).flatMap((rest) => QUESTIONS[i]!.answers.map((answer) => ({ [QUESTIONS[i]!.key]: answer.value, ...rest })));
    const every = combine(0);
    expect(every).toHaveLength(4 * 4 * 3 * 3 * 3);
    for (const answers of every) {
      const ranked = rank(list, answers);
      expect(ranked).toHaveLength(list.length);
      for (const { animal, match: result } of ranked) {
        expect(result.why.length, animal.name).toBeGreaterThan(0);
        expect(result.why.every((why) => why.trim().length > 5), animal.name).toBe(true);
      }
      const order = ranked.map(({ match: result }) => ['open', 'no', 'talk', 'fits'].indexOf(result.verdict));
      expect(order).toEqual([...order].sort((a, b) => b - a));
    }
  });
  it('keeps a dog who can’t live with children away from children', () => {
    const moses = by('moses');
    for (const who of ['big', 'mid', 'little']) expect(match(moses, { who }).verdict).toBe('no');
    expect(match(moses, { who: 'little' }).why[0]).toBe(moses.fit.kidsWhy);
    expect(match(moses, { who: 'adults' }).verdict).toBe('fits');
  });
  it('says how long an animal can be alone', () => {
    const result = match(by('gravy'), { away: 'h9' });
    expect(result.verdict).toBe('no');
    expect(result.why[0]).toContain('5 hours alone');
  });
  it('gives the same answer every time, and ignores made-up answers', () => {
    const answers = readAnswers({ who: 'little', pets: 'dragon', eve: 'couch' });
    expect(answers).toEqual({ who: 'little', eve: 'couch' });
    expect(rank(list, answers).map((row) => row.animal.slug)).toEqual(rank(list, answers).map((row) => row.animal.slug));
  });
  it('keeps the goat last. She works here.', () => {
    expect(rank(list, { who: 'adults', out: 'yard' }).at(-1)!.animal.slug).toBe('linda');
  });
});

describe('a day with', () => {
  const gravy = by('gravy');
  it('says when nobody is home for too long', () => {
    const clash = compareDays(gravy, USUAL_DAY).find((item) => item.size === 'big')!;
    expect(clash.text).toContain('You’re gone 9 hours');
    expect(clash.text).toContain('does 5');
  });
  it('finds nothing wrong for somebody who is home all day', () => {
    expect(compareDays(gravy, { up: 360, leave: 600, back: 600, bed: 1320 })).toEqual([]);
  });
  it('is strict about medicine while you’re out', () => {
    const clash = compareDays({ name: 'Test', aloneHours: 12, day: [{ start: 780, end: 790, kind: 'meds', label: 'Pill' }] }, USUAL_DAY);
    expect(clash).toHaveLength(1);
    expect(clash[0]).toMatchObject({ at: 780, size: 'big' });
  });
  it('keeps the 4 times in order', () => {
    const day = tidyDay({ up: 900, leave: 400, back: 300, bed: 200 });
    expect(day.up).toBeLessThanOrEqual(day.leave);
    expect(day.leave).toBeLessThanOrEqual(day.back);
    expect(day.back).toBeLessThanOrEqual(day.bed);
  });
  it('draws a line that starts and ends on the floor, for everybody', () => {
    for (const animal of here) {
      const path = dayPath(animal.day);
      expect(path).not.toMatch(/NaN|Infinity/);
      expect(path.startsWith(`M0 ${LINE.floor}`)).toBe(true);
      expect(path.trimEnd().endsWith(String(LINE.floor)), animal.name).toBe(true);
    }
  });
});

describe('visit times', () => {
  it('uses the shelter’s own day, not the UTC one', () => {
    // 7:30 PM in Tulsa is already the next day in UTC.
    expect(dayOf(Date.parse('2026-05-15T00:30:00Z'))).toBe('May 14, 2026');
  });
  const now = new Date('2026-05-14T15:00:00Z'); // Thursday, 10 AM in Tulsa
  it('come from the real opening hours', () => {
    const slots = visitSlots(now);
    // 3 hours of notice: the first is 1 PM. Thursday closes at 7 PM.
    expect(slots[0]).toBe('2026-05-14T13:00');
    expect(slots.filter((slot) => slot.startsWith('2026-05-14')).at(-1)).toBe('2026-05-14T18:30');
    // Closed on Mondays.
    expect(slots.some((slot) => slot.startsWith('2026-05-18'))).toBe(false);
  });
  it('skip closed days', () => {
    expect(visitSlots(now, { ...shelter, closedDates: ['2026-05-15'] }).some((slot) => slot.startsWith('2026-05-15'))).toBe(false);
  });
  it('stay right when the clocks change', () => {
    expect(visitSlots(new Date('2026-10-31T12:00:00Z')).filter((slot) => slot.startsWith('2026-11-01'))[0]).toBe('2026-11-01T12:00');
  });
  it('read like American English', () => {
    expect(slotLabel('2026-05-14T11:30')).toBe('Thursday, May 14, 2026, at 11:30 AM');
    expect(openNow(now)).toEqual({ long: 'Opens today at 11 AM', short: 'Opens at 11 AM' });
    // Monday is closed, so Sunday evening points to Tuesday.
    expect(openNow(new Date('2026-05-18T02:00:00Z'))).toEqual({ long: 'Closed now. Opens Tuesday at 11 AM', short: 'Opens Tue, 11 AM' });
  });
});

describe('forms', () => {
  it('give a reason for every question', () => {
    for (const field of [...ADOPT_STEPS.flatMap((step) => step.fields), ...FOSTER_FIELDS, ...VOLUNTEER_FIELDS]) expect(field.why.length, field.name).toBeGreaterThan(8);
  });
  it('say what is missing', () => {
    const { problems } = readForm(VOLUNTEER_FIELDS, { name: ' ', email: 'nope', phone: '123' });
    expect(Object.keys(problems).sort()).toEqual(['email', 'name', 'phone']);
  });
  it('refuse answers that aren’t on the list', () => {
    const home = ADOPT_STEPS.flatMap((step) => step.fields).filter((field) => field.name === 'home');
    expect(readForm(home, { home: 'castle' }).problems.home).toBeTruthy();
  });
});

describe('text from outside', () => {
  it('loses scripts, tags, and tricks', () => {
    expect(cleanText('Hi <script>alert(1)</script>there')).toBe('Hi there');
    expect(cleanText('<img src=x onerror=alert(1)>ok')).toBe('ok');
    expect(cleanText('<scr<script>x</script>ipt>alert(1)</script>')).not.toMatch(/<\/?script/i);
    expect(cleanText('a\u202Eb\u0000c')).toBe('abc');
    expect(cleanText('unfinished <script')).toBe('unfinished');
    expect(cleanLine('2 <3 dogs\nand  1 cat')).toBe('2 <3 dogs and 1 cat');
  });
  it('is escaped in emails and in JSON', () => {
    expect(escapeHtml('<b>"&')).not.toMatch(/[<>"]/);
    expect(safeJson('</script>')).not.toContain('</script>');
  });
  it('only links a donation page that is https', () => {
    expect(donationLink('https://example.org/give')).toBe('https://example.org/give');
    for (const bad of ['http://example.org', 'javascript:alert(1)', 'data:text/html,x', '//example.org', '', 'https://user:pass@example.org', 'ftp://example.org'])
      expect(donationLink(bad), bad).toBeNull();
  });
});

describe('files for other programs', () => {
  it('CSV cells can’t start a formula', () => {
    for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', '\r=1', ' =1', '|cmd', '%0A=1']) expect(csvCell(bad).replace(/^"/, ''), bad).toMatch(/^'/);
    expect(csvCell('O"Neil, Pat')).toBe('"O""Neil, Pat"');
    expect(toCsv([{ Name: '=HYPERLINK("x")' }])).toContain(`"'=HYPERLINK(""x"")"`);
  });
  it('calendar files are whole and use the shelter’s time', () => {
    const file = shiftCalendar({ id: '2026-05-14-walks', date: '2026-05-14', name: 'Dog walks', what: '3 dogs, 1 after the other; bring shoes', start: '10:00', end: '12:00' }, new Date(0));
    expect(file).toContain('DTSTART:20260514T150000Z');
    expect(file).toContain('DTEND:20260514T170000Z');
    expect(file).toContain('\\;');
    expect(file.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
  });
});
