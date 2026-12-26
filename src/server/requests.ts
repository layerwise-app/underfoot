import { and, eq, gte, sql } from 'drizzle-orm';
import { shelter } from '../shelter.config';
import { animal, application, foster, visit } from '../db/schema';
import { localParts, visitSlots } from '../domain/dates';
import { ADOPT_STEPS, FOSTER_FIELDS, readForm, TRAP } from '../domain/forms';
import { deliver, isToken, limit, newId, newToken, Problem, seconds, type Ctx } from './core';
import { applicationReceived, fosterReceived, visitChanged } from './emails';
import { syncSample } from './sample';

export type Sent = {
  /** `quiet`: a bot filled in the hidden field, and nothing was saved. */
  kind: 'created' | 'changed' | 'quiet';
  /** Only given to the person who owns the request. */
  token: string | null;
  emailed: boolean;
  visit: 'set' | 'taken' | 'none';
};
const QUIET: Sent = { kind: 'quiet', token: null, emailed: true, visit: 'none' };

const ADOPT_FIELDS = ADOPT_STEPS.flatMap((step) => step.fields);
const PRIVATE = ['name', 'email', 'phone', 'street', 'city', 'zip'];
const pickAnswers = (values: Record<string, string>) =>
  Object.fromEntries(Object.entries(values).filter(([key]) => !PRIVATE.includes(key)));

/** D1 wraps the SQLite message, so look at the whole chain. */
export function isTaken(error: unknown): boolean {
  for (let at: unknown = error; at instanceof Error; at = at.cause)
    if (/UNIQUE constraint failed|SQLITE_CONSTRAINT/i.test(at.message)) return true;
  return false;
}

/** Visit times nobody has yet. */
export async function freeSlots(ctx: Ctx): Promise<string[]> {
  const now = localParts(ctx.now);
  const taken = new Set(
    (await ctx.db.select({ slot: visit.slot }).from(visit).where(gte(visit.slot, `${now.date}T00:00`))).map((row) => row.slot)
  );
  return visitSlots(ctx.now).filter((slot) => !taken.has(slot));
}

/** Gives 1 visit time to 1 application. The unique slot in the database
 * decides when 2 people press the button in the same moment. */
async function takeSlot(ctx: Ctx, applicationId: string, slot: string): Promise<'set' | 'taken'> {
  try {
    await ctx.db
      .insert(visit)
      .values({ id: newId(), applicationId, slot, createdAt: ctx.now })
      .onConflictDoUpdate({ target: visit.applicationId, set: { slot, createdAt: ctx.now } });
    return 'set';
  } catch (error) {
    if (isTaken(error)) return 'taken';
    throw error;
  }
}

const TAKEN = 'Somebody just took that time. Pick another.';

export async function sendApplication(
  ctx: Ctx,
  input: { slug: string; form: Record<string, unknown>; ip: string }
): Promise<Sent> {
  if (input.form[TRAP]) return QUIET;
  await limit(ctx, 'adopt', input.ip);
  await syncSample(ctx);
  const [found] = await ctx.db
    .select({ id: animal.id, name: animal.name, status: animal.status, resident: animal.resident })
    .from(animal)
    .where(eq(animal.slug, input.slug));
  if (!found) throw new Problem('We don’t have an animal by that name.', 'missing');
  if (found.resident) throw new Problem(`${found.name} works here and isn’t up for adoption.`, 'conflict');
  if (found.status === 'adopted') throw new Problem(`${found.name} went home already.`, 'conflict');

  const { values, problems } = readForm(ADOPT_FIELDS, input.form);
  const slot = String(input.form.slot ?? '');
  if (slot && !visitSlots(ctx.now).includes(slot)) problems.slot = 'That time isn’t open. Pick another.';
  if (Object.keys(problems).length > 0) throw new Problem('A few answers are missing.', 'invalid', problems);

  const email = values.email!;
  const token = newToken();
  const row = {
    name: values.name,
    email,
    phone: values.phone,
    street: values.street,
    city: values.city,
    zip: values.zip,
    answers: pickAnswers(values),
    updatedAt: ctx.now
  };
  // The same person and animal again changes the first application.
  const [saved] = await ctx.db
    .insert(application)
    .values({ id: newId(), token, animalId: found.id, openKey: email, createdAt: ctx.now, ...row })
    .onConflictDoUpdate({ target: [application.animalId, application.openKey], set: row })
    .returning({ id: application.id, token: application.token });
  const changed = saved!.token !== token;
  const [had] = changed
    ? await ctx.db.select({ slot: visit.slot }).from(visit).where(eq(visit.applicationId, saved!.id))
    : [];
  const placed = slot && slot !== had?.slot ? await takeSlot(ctx, saved!.id, slot) : slot ? 'set' : 'none';
  const emailed = await deliver(
    ctx,
    applicationReceived(ctx, email, {
      name: values.name!,
      animal: found.name,
      token: saved!.token,
      slot: placed === 'set' ? slot : (had?.slot ?? null),
      changed
    })
  );
  // Whoever knows an email address must not get to the older request's link.
  const mine = !changed || input.form.token === saved!.token;
  return { kind: changed ? 'changed' : 'created', token: mine ? saved!.token : null, emailed, visit: placed };
}

export async function sendFoster(ctx: Ctx, input: { form: Record<string, unknown>; ip: string }): Promise<Sent> {
  if (!shelter.parts.foster) throw new Problem('We aren’t taking foster offers right now.', 'missing');
  if (input.form[TRAP]) return QUIET;
  await limit(ctx, 'foster', input.ip);
  const { values, problems } = readForm(FOSTER_FIELDS, input.form);
  if (Object.keys(problems).length > 0) throw new Problem('A few answers are missing.', 'invalid', problems);
  const email = values.email!;
  const token = newToken();
  const row = {
    name: values.name,
    email,
    phone: values.phone,
    street: values.street,
    city: values.city,
    zip: values.zip,
    answers: pickAnswers(values),
    updatedAt: ctx.now
  };
  const [saved] = await ctx.db
    .insert(foster)
    .values({ id: newId(), token, openKey: email, createdAt: ctx.now, ...row })
    .onConflictDoUpdate({ target: foster.openKey, set: row })
    .returning({ token: foster.token });
  const changed = saved!.token !== token;
  const emailed = await deliver(ctx, fosterReceived(ctx, email, { name: values.name!, token: saved!.token, changed }));
  const mine = !changed || input.form.token === saved!.token;
  return { kind: changed ? 'changed' : 'created', token: mine ? saved!.token : null, emailed, visit: 'none' };
}

export type RequestView = {
  type: 'adopt' | 'foster';
  animal: { slug: string; name: string; status: string } | null;
  /** Empty after the personal details were deleted. */
  name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  answers: Record<string, string>;
  status: string;
  answer: string | null;
  slot: string | null;
  sentAt: number;
  closed: boolean;
  scrubbed: boolean;
};

/** What the person with the private link sees. Staff's reasons and notes
 * aren't in here. */
export async function requestByToken(ctx: Ctx, token: unknown): Promise<RequestView | null> {
  if (!isToken(token)) return null;
  const [row] = await ctx.db
    .select({
      slug: animal.slug,
      animalName: animal.name,
      animalStatus: animal.status,
      name: application.name,
      email: application.email,
      phone: application.phone,
      street: application.street,
      city: application.city,
      zip: application.zip,
      answers: application.answers,
      status: application.status,
      answer: application.answer,
      createdAt: application.createdAt,
      closedAt: application.closedAt,
      scrubbedAt: application.scrubbedAt,
      slot: visit.slot
    })
    .from(application)
    .innerJoin(animal, eq(animal.id, application.animalId))
    .leftJoin(visit, eq(visit.applicationId, application.id))
    .where(eq(application.token, token));
  if (row)
    return {
      type: 'adopt',
      animal: { slug: row.slug, name: row.animalName, status: row.animalStatus },
      name: row.name,
      email: row.email,
      phone: row.phone,
      address: row.street ? `${row.street}, ${row.city} ${row.zip}` : null,
      answers: row.answers ?? {},
      status: row.status,
      answer: row.answer,
      slot: row.slot,
      sentAt: row.createdAt.getTime(),
      closed: row.closedAt !== null,
      scrubbed: row.scrubbedAt !== null
    };
  const [offer] = await ctx.db
    .select({
      name: foster.name,
      email: foster.email,
      phone: foster.phone,
      street: foster.street,
      city: foster.city,
      zip: foster.zip,
      answers: foster.answers,
      status: foster.status,
      answer: foster.answer,
      createdAt: foster.createdAt,
      closedAt: foster.closedAt,
      scrubbedAt: foster.scrubbedAt
    })
    .from(foster)
    .where(eq(foster.token, token));
  if (!offer) return null;
  return {
    type: 'foster',
    animal: null,
    name: offer.name,
    email: offer.email,
    phone: offer.phone,
    address: offer.street ? `${offer.street}, ${offer.city} ${offer.zip}` : null,
    answers: offer.answers ?? {},
    status: offer.status,
    answer: offer.answer,
    slot: null,
    sentAt: offer.createdAt.getTime(),
    closed: offer.closedAt !== null,
    scrubbed: offer.scrubbedAt !== null
  };
}

async function openApplication(ctx: Ctx, token: unknown) {
  const [row] = isToken(token)
    ? await ctx.db
        .select({
          id: application.id,
          name: application.name,
          email: application.email,
          closedAt: application.closedAt,
          animal: animal.name,
          slot: visit.slot
        })
        .from(application)
        .innerJoin(animal, eq(animal.id, application.animalId))
        .leftJoin(visit, eq(visit.applicationId, application.id))
        .where(eq(application.token, token))
    : [];
  if (!row) throw new Problem('This link doesn’t open a request.', 'missing');
  if (row.closedAt) throw new Problem('This request is closed, so it can’t be changed.', 'conflict');
  return row;
}

/** Books, moves, or (with an empty slot) cancels the visit. */
export async function setVisit(ctx: Ctx, input: { token: string; slot: string; ip: string }) {
  await limit(ctx, 'visit', input.ip, shelter.limits.formsPerHour * 2);
  const row = await openApplication(ctx, input.token);
  return moveVisit(ctx, { ...row, token: input.token }, input.slot);
}

export async function moveVisit(
  ctx: Ctx,
  row: { id: string; name: string | null; email: string | null; animal: string; slot: string | null; token: string },
  slot: string
) {
  if (slot === (row.slot ?? '')) return { emailed: false, slot: row.slot };
  if (slot) {
    if (!visitSlots(ctx.now).includes(slot)) throw new Problem('That time isn’t open. Pick another.', 'invalid', { slot: TAKEN });
    if ((await takeSlot(ctx, row.id, slot)) === 'taken') throw new Problem(TAKEN, 'conflict', { slot: TAKEN });
  } else {
    await ctx.db.delete(visit).where(eq(visit.applicationId, row.id));
  }
  const emailed = row.email
    ? await deliver(
        ctx,
        visitChanged(ctx, row.email, {
          name: row.name ?? '',
          animal: row.animal,
          token: row.token,
          slot: slot || null,
          moved: Boolean(row.slot)
        })
      )
    : false;
  return { emailed, slot: slot || null };
}

export async function withdraw(ctx: Ctx, input: { token: string; ip: string }) {
  await limit(ctx, 'withdraw', input.ip, shelter.limits.formsPerHour * 2);
  const closed = { status: 'withdrawn' as const, openKey: null, closedAt: ctx.now, updatedAt: ctx.now };
  const [offer] = isToken(input.token)
    ? await ctx.db
        .update(foster)
        .set(closed)
        .where(and(eq(foster.token, input.token), sql`${foster.closedAt} IS NULL`))
        .returning({ id: foster.id })
    : [];
  if (offer) return;
  const row = await openApplication(ctx, input.token);
  await ctx.db.batch([
    ctx.db.update(application).set(closed).where(eq(application.id, row.id)),
    ctx.db.delete(visit).where(eq(visit.applicationId, row.id)),
    // An animal that was held for this person is free again.
    ctx.db.run(sql`INSERT INTO "change" (id, animal_id, what, "from", "to", by, at)
      SELECT ${newId()}, id, 'status', 'hold', 'available', 'The applicant withdrew', ${seconds(ctx.now)} FROM animal WHERE held_for = ${row.id} AND status = 'hold'`),
    ctx.db
      .update(animal)
      .set({ status: 'available', heldFor: null, updatedAt: ctx.now })
      .where(and(eq(animal.heldFor, row.id), eq(animal.status, 'hold')))
  ]);
}

