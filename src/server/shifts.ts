import { and, asc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { shelter } from '../shelter.config';
import { shift, signup, volunteer } from '../db/schema';
import { addDays, localDate, localParts, weekday } from '../domain/dates';
import { readForm, TRAP, VOLUNTEER_FIELDS } from '../domain/forms';
import { deliver, getMeta, isToken, limit, newId, newToken, Problem, seconds, sha256, type Ctx } from './core';
import { shiftLetter } from './emails';
import { isTaken } from './requests';
import { sampleSignups } from '../domain/sample';
import { syncSample } from './sample';

export type ShiftView = {
  id: string;
  date: string;
  name: string;
  what: string;
  start: string;
  end: string;
  places: number;
  taken: number;
  cancelled: boolean;
};

let filled = '';
export const forgetShifts = () => {
  filled = '';
};

export function plannedShifts(from: string, days: number) {
  return Array.from({ length: days }, (_, i) => addDays(from, i)).flatMap((date) =>
    shelter.shifts
      .filter((plan) => plan.days.includes(weekday(date)))
      .map(({ id, name, what, start, end, places, needs }) => ({ id: `${date}-${id}`, date, name, what, start, end, places, needs }))
  );
}

/** The plan fills itself: the next weeks come from the config file, once a
 * day, when somebody opens a page that needs them. */
export async function fillShifts(ctx: Ctx): Promise<void> {
  const today = localDate(ctx.now);
  const print = `${today}|${(await sha256(JSON.stringify([shelter.shifts, shelter.parts.sampleShelter]))).slice(0, 12)}`;
  if (filled === print) return;
  await syncSample(ctx);
  if ((await getMeta(ctx, 'shifts')) !== print) {
    const rows = plannedShifts(today, shelter.limits.shiftWeeksAhead * 7 + 7);
    const signups = shelter.parts.sampleShelter ? sampleSignups(rows) : [];
    const at = seconds(ctx.now);
    await ctx.db.batch([
      // Sample people only join shifts that are new in this run.
      ctx.db.run(sql`INSERT OR IGNORE INTO meta (key, value)
        SELECT 'new-shift:' || (value ->> 'id'), '1' FROM json_each(${JSON.stringify(rows)}) WHERE value ->> 'id' NOT IN (SELECT id FROM shift)`),
      ctx.db.run(sql`INSERT OR IGNORE INTO shift (id, date, name, what, start, "end", places, needs, cancelled)
        SELECT value ->> 'id', value ->> 'date', value ->> 'name', value ->> 'what', value ->> 'start', value ->> 'end', value ->> 'places', value ->> 'needs', 0
        FROM json_each(${JSON.stringify(rows)})`),
      ctx.db.run(sql`INSERT OR IGNORE INTO signup (id, shift_id, volunteer_id, place, created_at)
        SELECT value ->> 'id', value ->> 'shiftId', value ->> 'volunteerId', value ->> 'place', ${at}
        FROM json_each(${JSON.stringify(signups)})
        WHERE ('new-shift:' || (value ->> 'shiftId')) IN (SELECT key FROM meta) AND (value ->> 'volunteerId') IN (SELECT id FROM volunteer)`),
      ctx.db.run(sql`DELETE FROM meta WHERE key LIKE 'new-shift:%'`),
      ctx.db.run(sql`INSERT INTO meta (key, value) VALUES ('shifts', ${print}) ON CONFLICT (key) DO UPDATE SET value = excluded.value`)
    ]);
  }
  filled = print;
}

const COUNT = sql<number>`(SELECT COUNT(*) FROM signup WHERE signup.shift_id = "shift"."id")`;

/** Public: how many places are free, never who has the others. */
export async function shiftsBetween(ctx: Ctx, from: string, to: string): Promise<ShiftView[]> {
  await fillShifts(ctx);
  return ctx.db
    .select({
      id: shift.id,
      date: shift.date,
      name: shift.name,
      what: shift.what,
      start: shift.start,
      end: shift.end,
      places: shift.places,
      taken: COUNT,
      cancelled: shift.cancelled
    })
    .from(shift)
    .where(and(gte(shift.date, from), lt(shift.date, to)))
    .orderBy(asc(shift.date), asc(shift.start));
}

/** Puts 1 person in the lowest free place, in 1 statement. No row comes back
 * when the shift is full, cancelled, or over. */
function takePlace(ctx: Ctx, shiftId: string, volunteerId: string) {
  const now = localParts(ctx.now);
  return sql`INSERT INTO signup (id, shift_id, volunteer_id, place, created_at)
    SELECT ${newId()}, s.id, ${volunteerId}, free.place, ${seconds(ctx.now)}
    FROM shift s, (
      SELECT MIN(n.value) AS place FROM json_each(${JSON.stringify(Array.from({ length: 40 }, (_, i) => i + 1))}) n
      WHERE n.value <= (SELECT places FROM shift WHERE id = ${shiftId})
        AND n.value NOT IN (SELECT place FROM signup WHERE shift_id = ${shiftId})
    ) free
    WHERE s.id = ${shiftId} AND s.cancelled = 0 AND free.place IS NOT NULL
      AND s.date || 'T' || s.start > ${`${now.date}T${now.time}`}`;
}

async function getShift(ctx: Ctx, id: string) {
  const [row] = await ctx.db
    .select({ id: shift.id, date: shift.date, name: shift.name, what: shift.what, start: shift.start, end: shift.end, cancelled: shift.cancelled })
    .from(shift)
    .where(eq(shift.id, id));
  return row ?? null;
}

const FULL = 'That shift just filled up. Thank you anyway. Pick another?';

export async function joinShift(
  ctx: Ctx,
  input: { shiftId: string; form: Record<string, unknown>; ip: string }
): Promise<{ kind: 'on' | 'quiet'; token: string | null; emailed: boolean }> {
  if (!shelter.parts.volunteer) throw new Problem('Volunteer shifts are off right now.', 'missing');
  if (input.form[TRAP]) return { kind: 'quiet', token: null, emailed: true };
  await limit(ctx, 'volunteer', input.ip, shelter.limits.formsPerHour * 2);
  await fillShifts(ctx);
  const found = await getShift(ctx, input.shiftId);
  if (!found) throw new Problem('We don’t have that shift.', 'missing');

  // Somebody with their private link doesn't type everything again.
  const known = isToken(input.form.token)
    ? (await ctx.db.select().from(volunteer).where(eq(volunteer.token, input.form.token)))[0]
    : undefined;
  let person: { id: string; token: string; name: string; email: string; emails: boolean };
  let mine = true;
  let isNew = false;
  if (known && !input.form.email) {
    person = known;
  } else {
    const { values, problems } = readForm(VOLUNTEER_FIELDS, input.form);
    if (Object.keys(problems).length > 0) throw new Problem('A few answers are missing.', 'invalid', problems);
    const token = newToken();
    const [saved] = await ctx.db
      .insert(volunteer)
      .values({ id: newId(), token, email: values.email!, name: values.name!, phone: values.phone!, about: values.about!, createdAt: ctx.now })
      // An address we know keeps its name and phone: only its owner, who has
      // the private link, may change them.
      .onConflictDoUpdate({
        target: volunteer.email,
        set: known?.email === values.email ? { name: values.name!, phone: values.phone!, about: values.about! } : { email: values.email! }
      })
      .returning();
    person = saved!;
    isNew = person.token === token;
    mine = isNew || person.token === input.form.token;
  }

  try {
    const result = await ctx.db.all(sql`${takePlace(ctx, input.shiftId, person.id)} RETURNING id`);
    if (result.length === 0) throw new Problem(found.cancelled ? 'We cancelled that shift.' : FULL, 'conflict');
  } catch (error) {
    // No place, so there's no reason to keep a name and a phone number.
    if (isNew)
      await ctx.db.run(sql`DELETE FROM volunteer WHERE id = ${person.id} AND NOT EXISTS (SELECT 1 FROM signup WHERE volunteer_id = ${person.id})`);
    if (!isTaken(error)) throw error;
    const [already] = await ctx.db
      .select({ id: signup.id })
      .from(signup)
      .where(and(eq(signup.shiftId, input.shiftId), eq(signup.volunteerId, person.id)));
    throw new Problem(already ? 'You’re already on that shift.' : FULL, 'conflict');
  }
  const emailed = person.emails
    ? await deliver(ctx, shiftLetter(ctx, person.email, { name: person.name, token: person.token, shift: found, kind: 'on' }))
    : false;
  return { kind: 'on', token: mine ? person.token : null, emailed };
}

async function byToken(ctx: Ctx, token: unknown) {
  const [person] = isToken(token) ? await ctx.db.select().from(volunteer).where(eq(volunteer.token, token)) : [];
  if (!person) throw new Problem('This link doesn’t open a volunteer page.', 'missing');
  return person;
}

export async function myShifts(ctx: Ctx, token: unknown) {
  if (!isToken(token)) return null;
  const [person] = await ctx.db
    .select({ id: volunteer.id, name: volunteer.name, emails: volunteer.emails })
    .from(volunteer)
    .where(eq(volunteer.token, token));
  if (!person) return null;
  await fillShifts(ctx);
  const today = localDate(ctx.now);
  const all = await shiftsBetween(ctx, today, addDays(today, shelter.limits.shiftWeeksAhead * 7));
  const mine = new Set(
    (await ctx.db.select({ id: signup.shiftId }).from(signup).where(eq(signup.volunteerId, person.id))).map((row) => row.id)
  );
  return {
    name: person.name,
    emails: person.emails,
    shifts: all.filter((row) => mine.has(row.id)),
    open: all.filter((row) => !mine.has(row.id) && !row.cancelled && row.taken < row.places)
  };
}

export async function leaveShift(ctx: Ctx, input: { token: string; shiftId: string; ip: string }) {
  await limit(ctx, 'shift-change', input.ip, shelter.limits.formsPerHour * 3);
  const person = await byToken(ctx, input.token);
  const gone = await ctx.db
    .delete(signup)
    .where(and(eq(signup.shiftId, input.shiftId), eq(signup.volunteerId, person.id)))
    .returning({ id: signup.id });
  if (gone.length === 0) throw new Problem('You aren’t on that shift.', 'missing');
  const found = await getShift(ctx, input.shiftId);
  const emailed =
    person.emails && found
      ? await deliver(ctx, shiftLetter(ctx, person.email, { name: person.name, token: person.token, shift: found, kind: 'off' }))
      : false;
  return { emailed };
}

/** Moves somebody in 1 transaction. If the new shift is full, they keep the old. */
export async function swapShift(ctx: Ctx, input: { token: string; from: string; to: string; ip: string }) {
  await limit(ctx, 'shift-change', input.ip, shelter.limits.formsPerHour * 3);
  const person = await byToken(ctx, input.token);
  const mine = await ctx.db
    .select({ shiftId: signup.shiftId })
    .from(signup)
    .where(and(eq(signup.volunteerId, person.id), inArray(signup.shiftId, [input.from, input.to])));
  if (!mine.some((row) => row.shiftId === input.from)) throw new Problem('You aren’t on that shift.', 'missing');
  if (mine.some((row) => row.shiftId === input.to)) throw new Problem('You’re already on that shift.', 'conflict');
  const found = await getShift(ctx, input.to);
  if (!found) throw new Problem('We don’t have that shift.', 'missing');
  try {
    await ctx.db.batch([
      ctx.db.run(takePlace(ctx, input.to, person.id)),
      ctx.db.run(sql`DELETE FROM signup WHERE shift_id = ${input.from} AND volunteer_id = ${person.id}
        AND EXISTS (SELECT 1 FROM signup WHERE shift_id = ${input.to} AND volunteer_id = ${person.id})`)
    ]);
  } catch (error) {
    if (isTaken(error)) throw new Problem(FULL, 'conflict');
    throw error;
  }
  const [on] = await ctx.db
    .select({ id: signup.id })
    .from(signup)
    .where(and(eq(signup.shiftId, input.to), eq(signup.volunteerId, person.id)));
  if (!on) throw new Problem(FULL, 'conflict');
  const emailed = person.emails
    ? await deliver(ctx, shiftLetter(ctx, person.email, { name: person.name, token: person.token, shift: found, kind: 'swap' }))
    : false;
  return { emailed };
}

export async function setEmails(ctx: Ctx, input: { token: string; on: boolean; ip: string }) {
  await limit(ctx, 'shift-change', input.ip, shelter.limits.formsPerHour * 3);
  const person = await byToken(ctx, input.token);
  await ctx.db.update(volunteer).set({ emails: input.on }).where(eq(volunteer.id, person.id));
}

export async function shiftForCalendar(ctx: Ctx, id: string) {
  await fillShifts(ctx);
  const found = await getShift(ctx, id);
  return found && !found.cancelled ? found : null;
}
