import { and, asc, desc, eq, gte, inArray, isNull, lt, ne, sql } from 'drizzle-orm';
import { shelter } from '../shelter.config';
import {
  animal,
  application,
  change,
  day,
  foster,
  invitation,
  need,
  note,
  photo,
  session,
  shift,
  signup,
  staffMember,
  user,
  visit,
  volunteer
} from '../db/schema';
import { toCsv } from '../domain/csv';
import { addDays, ageLabel, clock, localDate, localParts, shortDate } from '../domain/dates';
import { isEmail } from '../domain/forms';
import { NO_REASONS } from '../domain/letters';
import { can, ROLE_LABEL, type Capability } from '../domain/roles';
import { cleanLine, cleanText } from '../domain/text';
import {
  DAY_KINDS,
  STATUS_LABEL,
  type DayKind,
  type DayPart,
  type FitRule,
  type Role,
  type Species,
  type Status
} from '../domain/types';
import { deliver, newId, newToken, Problem, seconds, sha256, type Ctx } from './core';
import { answerLetter, shiftLetter, staffInvitation } from './emails';
import { animalBySlug, floor, needs as readNeeds } from './public';
import { freeSlots, moveVisit } from './requests';
import { syncSample } from './sample';
import { fillShifts } from './shifts';

export type Actor = { userId: string; name: string; email: string; role: Role };
export type Files = {
  put: (key: string, body: ArrayBuffer, type: string) => Promise<void>;
  remove: (keys: string[]) => Promise<void>;
};
export type StaffCtx = Ctx & { actor: Actor; files: Files };

const text = (value: unknown, name: string, max = 2000, required = true) => {
  const clean = cleanText(value, max);
  if (required && !clean) throw new Problem(`${name} is empty.`, 'invalid', { [name]: 'Write something here.' });
  return clean;
};
const key = (value: unknown) => {
  if (typeof value !== 'string' || !/^[\w:-]{1,80}$/.test(value)) throw new Problem('That doesn’t exist.', 'missing');
  return value;
};
const pick = <T extends string>(value: unknown, allowed: readonly T[], name: string): T => {
  if (!allowed.includes(value as T)) throw new Problem(`Pick a ${name}.`, 'invalid', { [name]: `Pick a ${name}.` });
  return value as T;
};
const whole = (value: unknown, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(Number(value) || 0)));

const log = (ctx: StaffCtx, animalId: string | null, what: string, from: string, to: string) =>
  ctx.db.insert(change).values({ id: newId(), animalId, what, from, to, by: ctx.actor.name, at: ctx.now });

const personColumns = {
  id: application.id,
  animalId: application.animalId,
  name: application.name,
  email: application.email,
  phone: application.phone,
  street: application.street,
  city: application.city,
  zip: application.zip,
  answers: application.answers,
  status: application.status,
  reason: application.reason,
  answer: application.answer,
  answeredBy: application.answeredBy,
  createdAt: application.createdAt,
  closedAt: application.closedAt,
  scrubbedAt: application.scrubbedAt,
  slot: visit.slot
};

const ms = (at: Date | null) => at?.getTime() ?? null;
const person = <T extends { createdAt: Date; closedAt: Date | null; scrubbedAt: Date | null }>(
  row: T
): Omit<T, 'createdAt' | 'closedAt' | 'scrubbedAt'> & { createdAt: number; closedAt: number | null; scrubbedAt: number | null } => ({
  ...row,
  createdAt: row.createdAt.getTime(),
  closedAt: ms(row.closedAt),
  scrubbedAt: ms(row.scrubbedAt)
});

async function oneAnimal(ctx: Ctx, id: string) {
  const [row] = await ctx.db.select().from(animal).where(eq(animal.id, id));
  if (!row) throw new Problem('That animal doesn’t exist.', 'missing');
  return row;
}

async function oneApplication(ctx: Ctx, id: string) {
  const [row] = await ctx.db
    .select({
      id: application.id,
      token: application.token,
      name: application.name,
      email: application.email,
      status: application.status,
      closedAt: application.closedAt,
      animalId: animal.id,
      animal: animal.name,
      slot: visit.slot
    })
    .from(application)
    .innerJoin(animal, eq(animal.id, application.animalId))
    .leftJoin(visit, eq(visit.applicationId, application.id))
    .where(eq(application.id, id));
  if (!row) throw new Problem('That application doesn’t exist.', 'missing');
  return row;
}

/** Deletes who, where, and what they wrote, some days after an answer. The
 * row stays for the count, with the kind of reason and no person in it. */
export async function deleteOldDetails(ctx: Ctx): Promise<number> {
  const before = seconds(new Date(ctx.now.getTime() - shelter.limits.deleteDetailsAfterDays * 86_400_000));
  const at = seconds(ctx.now);
  const wipe = (table: 'application' | 'foster') =>
    sql.raw(`UPDATE ${table} SET name = NULL, email = NULL, phone = NULL, street = NULL, city = NULL, zip = NULL, answers = NULL, answer = NULL, open_key = NULL,
      reason = CASE WHEN instr(reason, ':') > 0 THEN substr(reason, 1, instr(reason, ':') - 1) ELSE reason END,
      scrubbed_at = ${at} WHERE closed_at IS NOT NULL AND closed_at < ${before} AND scrubbed_at IS NULL RETURNING id`);
  const gone = [
    ...(await ctx.db.all<{ id: string }>(wipe('application'))),
    ...(await ctx.db.all<{ id: string }>(wipe('foster')))
  ];
  if (gone.length > 0) {
    await ctx.db.run(sql`DELETE FROM note WHERE application_id IN (SELECT id FROM application WHERE scrubbed_at IS NOT NULL)`);
    await ctx.db.run(sql`DELETE FROM visit WHERE application_id IN (SELECT id FROM application WHERE scrubbed_at IS NOT NULL)`);
  }
  return gone.length;
}

const reasonText = (reason: unknown, detail: unknown) => {
  const label = NO_REASONS.find((item) => item.value === reason)?.label;
  if (!label) throw new Problem('Write down why. It stays with staff.', 'invalid', { reason: 'Pick a reason.' });
  const more = cleanLine(detail, 300);
  if (reason === 'other' && !more) throw new Problem('Write down why. It stays with staff.', 'invalid', { detail: 'Say what it was.' });
  return more ? `${label}: ${more}` : label;
};

export type AnimalInput = {
  id?: string;
  name: string;
  species: Species;
  breed: string;
  sex: string;
  bornOn: string;
  weight: string;
  shoulderIn: number;
  standsCm: number;
  faces: string;
  line: string;
  story: string;
  energy: number;
  aloneHours: number;
  feeDollars: number;
  fit: FitRule;
  day: DayPart[];
  alts?: Record<string, string>;
};

type Op<I, O> = { can: Capability; run: (ctx: StaffCtx, input: I) => Promise<O> };
const op = <I, O>(capability: Capability, run: (ctx: StaffCtx, input: I) => Promise<O>): Op<I, O> => ({ can: capability, run });

export const ops = {
  me: op('any', async (ctx: StaffCtx, _input: Record<string, never>) => ({
    name: ctx.actor.name,
    email: ctx.actor.email,
    role: ctx.actor.role
  })),

  today: op('any', async (ctx: StaffCtx, _input: Record<string, never>) => {
    await syncSample(ctx);
    const { date } = localParts(ctx.now);
    const role = ctx.actor.role;
    const seesRequests = can(role, 'requests');
    const seesAnimals = can(role, 'animals');
    const seesShifts = can(role, 'shifts');
    if (seesShifts) await fillShifts(ctx);
    const visits = seesRequests
      ? await ctx.db
          .select({ applicationId: application.id, animalId: animal.id, animal: animal.name, person: application.name, phone: application.phone, slot: visit.slot })
          .from(visit)
          .innerJoin(application, eq(application.id, visit.applicationId))
          .innerJoin(animal, eq(animal.id, application.animalId))
          .where(and(gte(visit.slot, `${date}T00:00`), lt(visit.slot, `${addDays(date, 1)}T00:00`)))
          .orderBy(asc(visit.slot))
      : null;
    const applications = seesRequests
      ? (
          await ctx.db
            .select({ id: application.id, animalId: animal.id, animal: animal.name, person: application.name, sentAt: application.createdAt })
            .from(application)
            .innerJoin(animal, eq(animal.id, application.animalId))
            .where(eq(application.status, 'new'))
            .orderBy(asc(application.createdAt))
        ).map((row) => ({ ...row, sentAt: row.sentAt.getTime() }))
      : null;
    const fosters = seesRequests
      ? (await ctx.db.select({ id: foster.id }).from(foster).where(eq(foster.status, 'new'))).length
      : null;
    const given = seesAnimals
      ? await ctx.db
          .select({ animalId: change.animalId, key: change.to, by: change.by, at: change.at })
          .from(change)
          .where(and(eq(change.what, 'medicine'), eq(change.from, date)))
      : [];
    const medicine = seesAnimals
      ? (
          await ctx.db
            .select({ animalId: animal.id, animal: animal.name, status: animal.status, start: day.start, label: day.label })
            .from(day)
            .innerJoin(animal, eq(animal.id, day.animalId))
            .where(and(eq(day.kind, 'meds'), inArray(animal.status, ['available', 'hold', 'notready'])))
            .orderBy(asc(day.start), asc(animal.name))
        ).map(({ status: _status, ...row }) => {
          const done = given.find((item) => item.animalId === row.animalId && item.key === String(row.start));
          return { ...row, done: done ? { by: done.by, at: done.at.getTime() } : null };
        })
      : null;
    const shifts = seesShifts
      ? await ctx.db
          .select({
            id: shift.id,
            date: shift.date,
            name: shift.name,
            start: shift.start,
            end: shift.end,
            places: shift.places,
            needs: shift.needs,
            taken: sql<number>`(SELECT COUNT(*) FROM signup WHERE signup.shift_id = "shift"."id")`
          })
          .from(shift)
          .where(and(gte(shift.date, date), lt(shift.date, addDays(date, 3)), eq(shift.cancelled, false)))
          .orderBy(asc(shift.date), asc(shift.start))
      : null;
    return { date, visits, applications, fosters, medicine, shifts: shifts?.filter((row) => row.taken < row.needs) ?? null };
  }),

  'animal.list': op('animals', async (ctx: StaffCtx, _input: Record<string, never>) => {
    const here = await floor(ctx);
    const counts = await ctx.db
      .select({ animalId: application.animalId, open: sql<number>`COUNT(*)` })
      .from(application)
      .where(isNull(application.closedAt))
      .groupBy(application.animalId);
    return here.map((row) => ({ ...row, open: counts.find((item) => item.animalId === row.id)?.open ?? 0 }));
  }),

  'animal.get': op('animals', async (ctx: StaffCtx, input: { id: string }) => {
    const row = await oneAnimal(ctx, key(input.id));
    const found = (await animalBySlug(ctx, row.slug))!;
    const notes = await ctx.db
      .select({ id: note.id, kind: note.kind, body: note.body, by: note.by, at: note.at })
      .from(note)
      .where(eq(note.animalId, row.id))
      .orderBy(desc(note.at));
    const changes = await ctx.db
      .select({ id: change.id, what: change.what, from: change.from, to: change.to, by: change.by, at: change.at })
      .from(change)
      .where(and(eq(change.animalId, row.id), ne(change.what, 'medicine')))
      .orderBy(desc(change.at))
      .limit(40);
    const waiting = await ctx.db
      .select({ id: application.id, name: application.name, status: application.status })
      .from(application)
      .where(and(eq(application.animalId, row.id), isNull(application.closedAt)))
      .orderBy(asc(application.createdAt));
    return {
      animal: found,
      heldFor: row.heldFor,
      notes: notes.map((item) => ({ ...item, at: item.at.getTime() })),
      changes: changes.map((item) => ({ ...item, at: item.at.getTime() })),
      waiting
    };
  }),

  'animal.save': op('animals', async (ctx: StaffCtx, input: AnimalInput) => {
    const name = cleanLine(input.name, 40);
    if (!name) throw new Problem('Every animal needs a name.', 'invalid', { name: 'Every animal needs a name.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.bornOn) || Number.isNaN(Date.parse(input.bornOn)))
      throw new Problem('Pick an age.', 'invalid', { bornOn: 'Pick an age. A guess is fine.' });
    const answer = ['yes', 'ask', 'no'] as const;
    const fit = input.fit ?? {};
    const row = {
      name,
      species: pick(input.species, ['dog', 'cat', 'rabbit', 'goat'] as const, 'species'),
      breed: cleanLine(input.breed, 60) || 'Mixed',
      sex: cleanLine(input.sex, 10),
      bornOn: input.bornOn,
      weight: cleanLine(input.weight, 30),
      shoulderIn: whole(input.shoulderIn, 0, 60),
      standsCm: whole(input.standsCm, 5, 220),
      faces: pick(input.faces, ['left', 'right', 'front'] as const, 'direction'),
      line: cleanLine(input.line, 140),
      story: cleanText(input.story, 4000),
      energy: whole(input.energy, 1, 3),
      aloneHours: whole(input.aloneHours, 0, 12),
      feeDollars: whole(input.feeDollars, 0, 2000),
      fit: {
        kidsFrom: fit.kidsFrom === null ? null : whole(fit.kidsFrom, 0, 18),
        kidsWhy: cleanLine(fit.kidsWhy, 160),
        dogs: pick(fit.dogs, answer, 'answer'),
        dogsWhy: cleanLine(fit.dogsWhy, 160),
        cats: pick(fit.cats, answer, 'answer'),
        catsWhy: cleanLine(fit.catsWhy, 160),
        yard: pick(fit.yard, ['needed', 'nice', 'no'] as const, 'answer'),
        experience: Boolean(fit.experience)
      },
      source: 'edited',
      updatedAt: ctx.now
    };
    const parts = (Array.isArray(input.day) ? input.day : []).slice(0, 40).map((part) => {
      const start = whole(part.start, 0, 1439);
      return {
        start,
        end: Math.max(start + 5, whole(part.end, 5, 1440)),
        kind: pick(part.kind, DAY_KINDS, 'kind') as DayKind,
        label: cleanLine(part.label, 90)
      };
    });
    let id = input.id ? key(input.id) : '';
    let slug = '';
    if (id) {
      slug = (await oneAnimal(ctx, id)).slug;
      await ctx.db.batch([
        ctx.db.update(animal).set(row).where(eq(animal.id, id)),
        log(ctx, id, 'facts', '', 'edited')
      ]);
    } else {
      id = newId();
      const base =
        name.normalize('NFD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_]+/g, '-').slice(0, 40) || 'animal';
      const [used] = await ctx.db.select({ id: animal.id }).from(animal).where(eq(animal.slug, base));
      slug = used ? `${base}-${id.slice(0, 4)}` : base;
      await ctx.db.batch([
        ctx.db.insert(animal).values({
          id,
          slug,
          ...row,
          source: 'staff',
          status: 'notready',
          arrivedOn: localDate(ctx.now),
          createdAt: ctx.now
        }),
        log(ctx, id, 'status', '', 'notready')
      ]);
    }
    await ctx.db.batch([
      ctx.db.delete(day).where(eq(day.animalId, id)),
      ctx.db.run(sql`INSERT INTO day (id, animal_id, start, "end", kind, label)
        SELECT ${id} || '-d' || key || '-' || ${seconds(ctx.now)}, ${id}, value ->> 'start', value ->> 'end', value ->> 'kind', value ->> 'label' FROM json_each(${JSON.stringify(parts)})`)
    ]);
    for (const [src, alt] of Object.entries(input.alts ?? {}).slice(0, 8))
      await ctx.db
        .update(photo)
        .set({ alt: cleanLine(alt, 240) })
        .where(and(eq(photo.animalId, id), eq(photo.src, src)));
    return { id, slug };
  }),

  /** 1 step at a time: `from` is what this person saw. If somebody else was
   * quicker, nothing changes and they hear about it. */
  'animal.status': op(
    'animals',
    async (ctx: StaffCtx, input: { id: string; from: Status; to: Status; wentTo?: string; applicationId?: string | null }) => {
      const all = ['available', 'hold', 'foster', 'notready', 'adopted'] as const;
      const from = pick(input.from, all, 'status');
      const to = pick(input.to, all, 'status');
      const row = await oneAnimal(ctx, key(input.id));
      if (row.resident && to === 'adopted') throw new Problem(`${row.name} lives here.`, 'conflict');
      if (from === to) return { status: to, waiting: 0 };
      const applicationId = input.applicationId ? key(input.applicationId) : null;
      if (applicationId && (await oneApplication(ctx, applicationId)).animalId !== row.id)
        throw new Problem('That application is for another animal.', 'invalid');
      const wentTo = to === 'adopted' ? text(input.wentTo, 'wentTo', 140) : '';
      const changed = await ctx.db
        .update(animal)
        .set({
          status: to,
          heldFor: to === 'hold' ? applicationId : null,
          adoptedAt: to === 'adopted' ? ctx.now : null,
          wentTo,
          source: 'edited',
          updatedAt: ctx.now
        })
        .where(and(eq(animal.id, row.id), eq(animal.status, from)))
        .returning({ id: animal.id });
      if (changed.length === 0) {
        const now = await oneAnimal(ctx, row.id);
        throw new Problem(
          `Somebody was quicker: ${row.name} is now “${STATUS_LABEL[now.status]}.” Look again before you change it.`,
          'conflict'
        );
      }
      await log(ctx, row.id, 'status', from, to);
      if (to === 'adopted') {
        if (applicationId)
          await ctx.db
            .update(application)
            .set({ status: 'home', openKey: null, closedAt: ctx.now, updatedAt: ctx.now, answeredBy: ctx.actor.name })
            .where(and(eq(application.id, applicationId), isNull(application.closedAt)));
        await ctx.db.run(sql`DELETE FROM visit WHERE application_id IN (SELECT id FROM application WHERE animal_id = ${row.id})`);
      }
      const waiting = await ctx.db
        .select({ id: application.id })
        .from(application)
        .where(and(eq(application.animalId, row.id), isNull(application.closedAt)));
      return { status: to, waiting: waiting.length };
    }
  ),

  'animal.note': op('animals', async (ctx: StaffCtx, input: { animalId: string; kind: 'staff' | 'medical'; body: string }) => {
    const row = await oneAnimal(ctx, key(input.animalId));
    await ctx.db.insert(note).values({
      id: newId(),
      animalId: row.id,
      kind: pick(input.kind, ['staff', 'medical'] as const, 'kind'),
      body: text(input.body, 'body', 1500),
      by: ctx.actor.name,
      at: ctx.now
    });
    return { ok: true };
  }),

  'medicine.given': op('animals', async (ctx: StaffCtx, input: { animalId: string; start: number }) => {
    const row = await oneAnimal(ctx, key(input.animalId));
    const date = localDate(ctx.now);
    const slot = String(whole(input.start, 0, 1439));
    // The id is the dose, so 2 people can't both write it down.
    const saved = await ctx.db
      .insert(change)
      .values({ id: `med-${row.id}-${date}-${slot}`, animalId: row.id, what: 'medicine', from: date, to: slot, by: ctx.actor.name, at: ctx.now })
      .onConflictDoNothing()
      .returning({ id: change.id });
    if (saved.length === 0) throw new Problem('Somebody already gave this. Don’t give it twice.', 'conflict');
    return { by: ctx.actor.name, at: ctx.now.getTime() };
  }),

  'photo.add': op(
    'animals',
    async (
      ctx: StaffCtx,
      input: {
        animalId: string;
        kind: 'photo' | 'cutout' | 'share';
        alt: string;
        width: number;
        height: number;
        files: Array<{ suffix: string; body: ArrayBuffer }>;
      }
    ) => {
      const row = await oneAnimal(ctx, key(input.animalId));
      const kind = pick(input.kind, ['photo', 'cutout', 'share'] as const, 'kind');
      const suffixes = { photo: ['-480.webp', '-960.webp', '-1600.webp'], cutout: ['.webp', '-s.webp'], share: ['.jpg'] }[kind];
      if (input.files.length !== suffixes.length || !input.files.every((file) => suffixes.includes(file.suffix)))
        throw new Problem('Those files don’t belong together. Pick the photo again.');
      const types = input.files.map((file) => checkImage(file.body));
      const have = await ctx.db.select({ id: photo.id, kind: photo.kind, src: photo.src, stored: photo.stored }).from(photo).where(eq(photo.animalId, row.id));
      if (kind === 'photo' && have.filter((item) => item.kind === 'photo').length >= shelter.limits.photosPerAnimal)
        throw new Problem(`${shelter.limits.photosPerAnimal} photos is the most. Take 1 out first.`, 'limit');
      const id = newId();
      for (const [i, file] of input.files.entries()) await ctx.files.put(`animals/${id}${file.suffix}`, file.body, types[i]!);
      if (kind !== 'photo') await dropPhotos(ctx, have.filter((item) => item.kind === kind || (kind === 'cutout' && item.kind === 'face')));
      await ctx.db.insert(photo).values({
        id,
        animalId: row.id,
        kind,
        src: `/photo/${id}`,
        stored: true,
        alt: cleanLine(input.alt, 240) || `${row.name}, ${row.breed}`,
        width: whole(input.width, 1, 20_000),
        height: whole(input.height, 1, 20_000),
        position: have.length
      });
      await ctx.db.batch([
        ctx.db.update(animal).set({ source: sql`CASE WHEN source = 'sample' THEN 'edited' ELSE source END`, updatedAt: ctx.now }).where(eq(animal.id, row.id)),
        log(ctx, row.id, 'photo', '', kind)
      ]);
      return { src: `/photo/${id}` };
    }
  ),

  'photo.remove': op('animals', async (ctx: StaffCtx, input: { animalId: string; src: string }) => {
    const row = await oneAnimal(ctx, key(input.animalId));
    const found = await ctx.db
      .select({ id: photo.id, kind: photo.kind, src: photo.src, stored: photo.stored })
      .from(photo)
      .where(and(eq(photo.animalId, row.id), eq(photo.src, String(input.src))));
    if (found.length === 0) throw new Problem('That photo is gone already.', 'missing');
    await dropPhotos(ctx, found);
    await ctx.db.batch([
      ctx.db.update(animal).set({ source: sql`CASE WHEN source = 'sample' THEN 'edited' ELSE source END`, updatedAt: ctx.now }).where(eq(animal.id, row.id)),
      log(ctx, row.id, 'photo', found[0]!.kind, '')
    ]);
    return { ok: true };
  }),

  'needs.get': op('animals', async (ctx: StaffCtx, _input: Record<string, never>) => readNeeds(ctx)),

  'needs.save': op('animals', async (ctx: StaffCtx, input: { needs: Array<{ label: string; amount: string }> }) => {
    const rows = (Array.isArray(input.needs) ? input.needs : [])
      .slice(0, 20)
      .map((row) => ({ label: cleanLine(row.label, 60), amount: cleanLine(row.amount, 20) }))
      .filter((row) => row.label);
    await ctx.db.batch([
      ctx.db.delete(need),
      ctx.db.run(sql`INSERT INTO need (id, label, amount, position)
        SELECT ${newId()} || key, value ->> 'label', value ->> 'amount', key FROM json_each(${JSON.stringify(rows)})`),
      log(ctx, null, 'needs', '', `${rows.length} things`)
    ]);
    return { ok: true };
  }),

  'request.list': op('requests', async (ctx: StaffCtx, _input: Record<string, never>) => {
    const deleted = await deleteOldDetails(ctx);
    await syncSample(ctx);
    const rows = await ctx.db
      .select({ ...personColumns, animal: animal.name, animalStatus: animal.status })
      .from(application)
      .innerJoin(animal, eq(animal.id, application.animalId))
      .leftJoin(visit, eq(visit.applicationId, application.id))
      .orderBy(asc(application.createdAt));
    const offers = await ctx.db
      .select({
        id: foster.id,
        name: foster.name,
        email: foster.email,
        phone: foster.phone,
        street: foster.street,
        city: foster.city,
        zip: foster.zip,
        answers: foster.answers,
        status: foster.status,
        reason: foster.reason,
        answer: foster.answer,
        answeredBy: foster.answeredBy,
        createdAt: foster.createdAt,
        closedAt: foster.closedAt,
        scrubbedAt: foster.scrubbedAt
      })
      .from(foster)
      .orderBy(asc(foster.createdAt));
    return { deleted, applications: rows.map(person), fosters: offers.map(person) };
  }),

  'request.animal': op('requests', async (ctx: StaffCtx, input: { animalId: string }) => {
    await deleteOldDetails(ctx);
    const row = await oneAnimal(ctx, key(input.animalId));
    const found = (await animalBySlug(ctx, row.slug))!;
    const rows = await ctx.db
      .select(personColumns)
      .from(application)
      .leftJoin(visit, eq(visit.applicationId, application.id))
      .where(eq(application.animalId, row.id))
      .orderBy(asc(application.createdAt));
    const notes = await ctx.db
      .select({ id: note.id, applicationId: note.applicationId, body: note.body, by: note.by, at: note.at })
      .from(note)
      .where(sql`${note.applicationId} IN (SELECT id FROM application WHERE animal_id = ${row.id})`)
      .orderBy(asc(note.at));
    return {
      animal: found,
      heldFor: row.heldFor,
      applications: rows.map((item) => ({
        ...person(item),
        notes: notes.filter((n) => n.applicationId === item.id).map((n) => ({ id: n.id, body: n.body, by: n.by, at: n.at.getTime() }))
      }))
    };
  }),

  'request.note': op('requests', async (ctx: StaffCtx, input: { applicationId: string; body: string }) => {
    const row = await oneApplication(ctx, key(input.applicationId));
    const body = text(input.body, 'body', 1500);
    await ctx.db.batch([
      ctx.db.insert(note).values({ id: newId(), applicationId: row.id, kind: 'staff', body, by: ctx.actor.name, at: ctx.now }),
      ctx.db.update(application).set({ status: 'reading' }).where(and(eq(application.id, row.id), eq(application.status, 'new')))
    ]);
    return { ok: true };
  }),

  slots: op('requests', async (ctx: StaffCtx, _input: Record<string, never>) => freeSlots(ctx)),

  'request.visit': op('requests', async (ctx: StaffCtx, input: { applicationId: string; slot: string }) => {
    const row = await oneApplication(ctx, key(input.applicationId));
    if (row.closedAt) throw new Problem('This application is closed.', 'conflict');
    return moveVisit(ctx, row, String(input.slot ?? ''));
  }),

  'request.answer': op(
    'requests',
    async (ctx: StaffCtx, input: { applicationId: string; yes: boolean; reason?: string; detail?: string; answer: string }) => {
      const row = await oneApplication(ctx, key(input.applicationId));
      const answer = text(input.answer, 'answer', 4000);
      const reason = input.yes ? null : reasonText(input.reason, input.detail);
      const saved = await ctx.db
        .update(application)
        .set(
          input.yes
            ? { status: 'yes', answer, reason: null, answeredBy: ctx.actor.name, updatedAt: ctx.now }
            : { status: 'no', answer, reason, answeredBy: ctx.actor.name, updatedAt: ctx.now, closedAt: ctx.now, openKey: null }
        )
        .where(and(eq(application.id, row.id), isNull(application.closedAt)))
        .returning({ id: application.id });
      if (saved.length === 0) throw new Problem('Somebody already answered. Nothing was sent.', 'conflict');
      if (!input.yes) await ctx.db.delete(visit).where(eq(visit.applicationId, row.id));
      const emailed = row.email
        ? await deliver(ctx, answerLetter(ctx, row.email, { animal: row.animal, yes: input.yes, answer, token: row.token }))
        : false;
      return { emailed };
    }
  ),

  'foster.answer': op(
    'requests',
    async (ctx: StaffCtx, input: { id: string; yes: boolean; reason?: string; detail?: string; answer: string }) => {
      const [row] = await ctx.db.select().from(foster).where(eq(foster.id, key(input.id)));
      if (!row) throw new Problem('That offer doesn’t exist.', 'missing');
      const answer = text(input.answer, 'answer', 4000);
      const reason = input.yes ? null : reasonText(input.reason, input.detail);
      const saved = await ctx.db
        .update(foster)
        .set(
          input.yes
            ? { status: 'yes', answer, reason: null, answeredBy: ctx.actor.name, updatedAt: ctx.now }
            : { status: 'no', answer, reason, answeredBy: ctx.actor.name, updatedAt: ctx.now, closedAt: ctx.now, openKey: null }
        )
        .where(and(eq(foster.id, row.id), isNull(foster.closedAt)))
        .returning({ id: foster.id });
      if (saved.length === 0) throw new Problem('Somebody already answered. Nothing was sent.', 'conflict');
      const emailed = row.email
        ? await deliver(ctx, answerLetter(ctx, row.email, { animal: 'fostering', yes: input.yes, answer, token: row.token }))
        : false;
      return { emailed };
    }
  ),

  'shift.week': op('shifts', async (ctx: StaffCtx, input: { from: string }) => {
    await fillShifts(ctx);
    const today = localDate(ctx.now);
    const from = /^\d{4}-\d{2}-\d{2}$/.test(input.from ?? '') && !Number.isNaN(Date.parse(input.from)) ? input.from : today;
    const rows = await ctx.db
      .select()
      .from(shift)
      .where(and(gte(shift.date, from), lt(shift.date, addDays(from, 7))))
      .orderBy(asc(shift.date), asc(shift.start));
    const people = await ctx.db
      .select({ id: signup.id, shiftId: signup.shiftId, place: signup.place, name: volunteer.name, phone: volunteer.phone, email: volunteer.email, about: volunteer.about })
      .from(signup)
      .innerJoin(volunteer, eq(volunteer.id, signup.volunteerId))
      .where(and(gte(signup.shiftId, from), lt(signup.shiftId, addDays(from, 7))))
      .orderBy(asc(signup.place));
    return { from, today, shifts: rows.map((row) => ({ ...row, people: people.filter((item) => item.shiftId === row.id) })) };
  }),

  'shift.set': op('shifts', async (ctx: StaffCtx, input: { id: string; places?: number; cancelled?: boolean }) => {
    const [row] = await ctx.db.select().from(shift).where(eq(shift.id, key(input.id)));
    if (!row) throw new Problem('That shift doesn’t exist.', 'missing');
    const people = await ctx.db
      .select({ place: signup.place, name: volunteer.name, email: volunteer.email, token: volunteer.token, emails: volunteer.emails })
      .from(signup)
      .innerJoin(volunteer, eq(volunteer.id, signup.volunteerId))
      .where(eq(signup.shiftId, row.id));
    const places = input.places === undefined ? row.places : whole(input.places, 1, 20);
    if (places < Math.max(0, ...people.map((item) => item.place)))
      throw new Problem(`${people.length} people are on this shift already.`, 'conflict');
    const cancelled = input.cancelled ?? row.cancelled;
    await ctx.db.update(shift).set({ places, needs: Math.min(row.needs, places), cancelled }).where(eq(shift.id, row.id));
    await log(ctx, null, 'shift', row.id, cancelled ? 'cancelled' : `${places} places`);
    let emailed = 0;
    if (cancelled && !row.cancelled)
      for (const item of people)
        if (item.emails && (await deliver(ctx, shiftLetter(ctx, item.email, { name: item.name, token: item.token, shift: row, kind: 'cancelled' }))))
          emailed++;
    return { emailed, people: people.length };
  }),

  'shift.remove': op('shifts', async (ctx: StaffCtx, input: { signupId: string }) => {
    const gone = await ctx.db.delete(signup).where(eq(signup.id, key(input.signupId))).returning({ shiftId: signup.shiftId });
    if (gone.length === 0) throw new Problem('They’re off that shift already.', 'missing');
    return { ok: true };
  }),

  'people.list': op('people', async (ctx: StaffCtx, _input: Record<string, never>) => {
    const members = await ctx.db
      .select({ userId: staffMember.userId, name: user.name, email: user.email, role: staffMember.role, since: staffMember.createdAt })
      .from(staffMember)
      .innerJoin(user, eq(user.id, staffMember.userId))
      .where(isNull(staffMember.removedAt))
      .orderBy(asc(staffMember.createdAt));
    const invitations = await ctx.db
      .select({ id: invitation.id, email: invitation.email, role: invitation.role, expiresAt: invitation.expiresAt })
      .from(invitation)
      .where(and(isNull(invitation.usedAt), gte(invitation.expiresAt, ctx.now)))
      .orderBy(desc(invitation.createdAt));
    return {
      members: members.map((row) => ({ ...row, since: row.since.getTime() })),
      invitations: invitations.map((row) => ({ ...row, expiresAt: row.expiresAt.getTime() }))
    };
  }),

  'people.invite': op('people', async (ctx: StaffCtx, input: { email: string; role: Role }) => {
    const email = cleanLine(input.email, 160).toLowerCase();
    if (!isEmail(email)) throw new Problem('Check the email address.', 'invalid', { email: 'It should look like name@example.com.' });
    const role = pick(input.role, ['owner', 'staff', 'lead'] as const, 'role');
    const [member] = await ctx.db
      .select({ id: user.id })
      .from(staffMember)
      .innerJoin(user, eq(user.id, staffMember.userId))
      .where(and(eq(user.email, email), isNull(staffMember.removedAt)));
    if (member) throw new Problem('They work here already.', 'conflict');
    const token = newToken();
    const tokenHash = await sha256(token);
    await ctx.db.batch([
      ctx.db.delete(invitation).where(and(eq(invitation.email, email), isNull(invitation.usedAt))),
      ctx.db.insert(invitation).values({
        id: newId(),
        email,
        role,
        tokenHash,
        invitedBy: ctx.actor.name,
        createdAt: ctx.now,
        expiresAt: new Date(ctx.now.getTime() + shelter.limits.inviteDays * 86_400_000)
      }),
      log(ctx, null, 'invitation', '', ROLE_LABEL[role])
    ]);
    const emailed = await deliver(ctx, staffInvitation(ctx, email, { by: ctx.actor.name, role, token }));
    // Shown once, so an invitation still works when the email doesn't.
    return { emailed, link: `${ctx.origin}/join/${token}` };
  }),

  'people.uninvite': op('people', async (ctx: StaffCtx, input: { id: string }) => {
    await ctx.db.delete(invitation).where(and(eq(invitation.id, key(input.id)), isNull(invitation.usedAt)));
    return { ok: true };
  }),

  'people.role': op('people', async (ctx: StaffCtx, input: { userId: string; role: Role }) => {
    const role = pick(input.role, ['owner', 'staff', 'lead'] as const, 'role');
    await keepAnOwner(ctx, key(input.userId), role === 'owner');
    await ctx.db.update(staffMember).set({ role }).where(and(eq(staffMember.userId, input.userId), isNull(staffMember.removedAt)));
    await log(ctx, null, 'role', '', ROLE_LABEL[role]);
    return { ok: true };
  }),

  /** Takes effect at once: the role is read again on every request. */
  'people.remove': op('people', async (ctx: StaffCtx, input: { userId: string }) => {
    await keepAnOwner(ctx, key(input.userId), false);
    await ctx.db.batch([
      ctx.db.update(staffMember).set({ removedAt: ctx.now }).where(eq(staffMember.userId, input.userId)),
      ctx.db.delete(session).where(eq(session.userId, input.userId)),
      log(ctx, null, 'staff', '', 'removed')
    ]);
    return { ok: true };
  }),

  'export.animals': op('animals', async (ctx: StaffCtx, _input: Record<string, never>) => {
    await syncSample(ctx);
    const today = localDate(ctx.now);
    const rows = await ctx.db.select().from(animal).orderBy(asc(animal.name));
    return {
      file: `animals-${today}.csv`,
      csv: toCsv(
        rows.map((row) => ({
          Name: row.name,
          Species: row.species,
          Breed: row.breed,
          Sex: row.sex,
          Age: ageLabel(row.bornOn, today),
          Weight: row.weight,
          'Shoulder (in)': row.shoulderIn,
          Status: STATUS_LABEL[row.status],
          Arrived: row.arrivedOn,
          'Went home': row.adoptedAt ? localDate(row.adoptedAt) : '',
          'Went to': row.wentTo,
          Fee: row.feeDollars
        }))
      )
    };
  }),

  'export.requests': op('requests', async (ctx: StaffCtx, _input: Record<string, never>) => {
    await deleteOldDetails(ctx);
    const rows = await ctx.db
      .select({ ...personColumns, animal: animal.name })
      .from(application)
      .innerJoin(animal, eq(animal.id, application.animalId))
      .leftJoin(visit, eq(visit.applicationId, application.id))
      .orderBy(asc(application.createdAt));
    return {
      file: `applications-${localDate(ctx.now)}.csv`,
      csv: toCsv(
        rows.map((row) => ({
          Animal: row.animal,
          Sent: localDate(row.createdAt),
          Status: row.status,
          Name: row.name,
          Email: row.email,
          Phone: row.phone,
          Street: row.street,
          City: row.city,
          ZIP: row.zip,
          Visit: row.slot ? `${shortDate(row.slot)}, ${clock(row.slot.slice(11))}` : '',
          Home: row.answers?.home,
          People: row.answers?.people,
          Pets: row.answers?.pets,
          'Hours alone': row.answers?.away,
          'Why this animal': row.answers?.reason,
          Before: row.answers?.past,
          'Reason for a no': row.reason,
          'Answered by': row.answeredBy
        }))
      )
    };
  }),

  'export.shifts': op('shifts', async (ctx: StaffCtx, _input: Record<string, never>) => {
    await fillShifts(ctx);
    const rows = await ctx.db
      .select({ date: shift.date, start: shift.start, end: shift.end, shift: shift.name, name: volunteer.name, email: volunteer.email, phone: volunteer.phone, about: volunteer.about })
      .from(signup)
      .innerJoin(shift, eq(shift.id, signup.shiftId))
      .innerJoin(volunteer, eq(volunteer.id, signup.volunteerId))
      .orderBy(asc(shift.date), asc(shift.start), asc(signup.place));
    return {
      file: `shifts-${localDate(ctx.now)}.csv`,
      csv: toCsv(
        rows.map((row) => ({
          Date: row.date,
          From: clock(row.start),
          To: clock(row.end),
          Shift: row.shift,
          Name: row.name,
          Email: row.email,
          Phone: row.phone,
          Notes: row.about
        }))
      )
    };
  })
};

async function keepAnOwner(ctx: StaffCtx, userId: string, staysOwner: boolean) {
  const owners = await ctx.db
    .select({ userId: staffMember.userId })
    .from(staffMember)
    .where(and(eq(staffMember.role, 'owner'), isNull(staffMember.removedAt)));
  if (!staysOwner && owners.length === 1 && owners[0]!.userId === userId)
    throw new Problem('There has to be at least 1 owner. Make somebody else an owner first.', 'conflict');
}

async function dropPhotos(ctx: StaffCtx, rows: Array<{ id: string; kind: string; stored: boolean }>) {
  if (rows.length === 0) return;
  await ctx.db.delete(photo).where(inArray(photo.id, rows.map((row) => row.id)));
  const keys = rows
    .filter((row) => row.stored)
    .flatMap((row) =>
      (row.kind === 'photo' ? ['-480.webp', '-960.webp', '-1600.webp'] : row.kind === 'cutout' ? ['.webp', '-s.webp'] : ['.jpg']).map(
        (suffix) => `animals/${row.id}${suffix}`
      )
    );
  if (keys.length > 0) await ctx.files.remove(keys).catch(() => console.warn('[photo] old files stay in Storage'));
}

/** JPEG, PNG, or WebP by its first bytes, 10 MB or less, and without the
 * block that can hold the place where it was taken. */
export function checkImage(body: ArrayBuffer): string {
  if (body.byteLength > shelter.limits.photoBytes) throw new Problem('That photo is over 10 MB.', 'limit');
  const bytes = new Uint8Array(body);
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  const type =
    bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      ? 'image/jpeg'
      : bytes[0] === 0x89 && ascii(1, 4) === 'PNG'
        ? 'image/png'
        : ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP'
          ? 'image/webp'
          : null;
  if (!type) throw new Problem('We can use JPEG, PNG, and WebP photos.');
  if (hasMetadata(bytes, type)) throw new Problem('That file still says where it was taken. Pick it again here, and the page removes that.');
  return type;
}

function hasMetadata(bytes: Uint8Array, type: string): boolean {
  const word = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (type === 'image/jpeg') {
    let at = 2;
    while (at + 4 < bytes.length && bytes[at] === 0xff) {
      const marker = bytes[at + 1]!;
      if (marker === 0xda) break;
      if (marker === 0xe1) return true;
      at += 2 + view.getUint16(at + 2);
    }
    return false;
  }
  if (type === 'image/png') {
    for (let at = 8; at + 8 < bytes.length; at += 12 + view.getUint32(at)) if (['eXIf', 'tEXt', 'iTXt', 'zTXt'].includes(word(at + 4))) return true;
    return false;
  }
  for (let at = 12; at + 8 < bytes.length; ) {
    if (['EXIF', 'XMP '].includes(word(at))) return true;
    const size = view.getUint32(at + 4, true);
    at += 8 + size + (size % 2);
  }
  return false;
}

export type Ops = typeof ops;
export type OpName = keyof Ops;
export type OpInput<K extends OpName> = Parameters<Ops[K]['run']>[1];
export type OpOutput<K extends OpName> = Awaited<ReturnType<Ops[K]['run']>>;
export type StaffResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: Problem['code'] | 'error'; message: string; fields: Record<string, string> };

/** The only way in. The role is checked here for every function. */
export async function runStaff<K extends OpName>(
  ctx: Ctx & { files: Files },
  actor: Actor | null,
  name: K,
  input: OpInput<K>
): Promise<StaffResult<OpOutput<K>>> {
  try {
    if (!Object.hasOwn(ops, name)) throw new Problem('We don’t know how to do that.', 'missing');
    const chosen = ops[name] as Op<OpInput<K>, OpOutput<K>>;
    if (!actor) throw new Problem('Please sign in.', 'denied');
    if (!can(actor.role, chosen.can)) throw new Problem('Your role can’t do this. Ask an owner.', 'denied');
    return { ok: true, data: await chosen.run({ ...ctx, actor }, (input ?? {}) as OpInput<K>) };
  } catch (error) {
    return toResult(error);
  }
}

/** What went wrong, without anything from the inside. */
export function toResult(error: unknown): Extract<StaffResult<never>, { ok: false }> {
  if (error instanceof Problem) return { ok: false, code: error.code, message: error.message, fields: error.fields };
  console.error('[server]', error instanceof Error ? error.name : 'unknown error');
  return { ok: false, code: 'error', message: 'Something broke on our side. Nothing was changed. Please try again.', fields: {} };
}
