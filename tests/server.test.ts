import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { animal, application, attempt, change, emailDay, foster, invitation, meta, need, note, session, shift, signup, staffMember, user, visit, volunteer } from '~/db/schema';
import { addDays } from '~/domain/dates';
import { can, type Capability } from '~/domain/roles';
import type { Role, Status } from '~/domain/types';
import { deliver, limit, newToken, sha256, takeEmail, type Ctx } from '~/server/core';
import { acceptInvitation, actorFor, maySignUp, readInvitation } from '~/server/members';
import { animalBySlug, floor, floorStatus, needs, sitemapSlugs, storedPhoto, wentHome } from '~/server/public';
import { freeSlots, requestByToken, sendApplication, sendFoster, setVisit, withdraw } from '~/server/requests';
import { fillShifts, joinShift, leaveShift, myShifts, setEmails, shiftsBetween, swapShift } from '~/server/shifts';
import { checkImage, ops, runStaff, type Actor, type OpInput, type OpName } from '~/server/staff';
import { shelter } from '~/shelter.config';
import { all, DAY, files, form, hire, later, open, person, SECRET } from './shelter';

let ctx: Ctx;
let sent: Awaited<ReturnType<typeof open>>['sent'];
const ip = '203.0.113.9';
const as = <K extends OpName>(actor: Actor | null, op: K, input: OpInput<K>) => runStaff({ ...ctx, files }, actor, op, input);
const must = async <K extends OpName>(actor: Actor, op: K, input: OpInput<K>) => {
  const result = await as(actor, op, input);
  if (!result.ok) throw new Error(`${op}: ${result.message}`);
  return result.data;
};
const count = (list: PromiseSettledResult<unknown>[], status: 'fulfilled' | 'rejected') => list.filter((item) => item.status === status).length;

beforeEach(async () => {
  ({ ctx, sent } = await open());
});

describe('2 people in the same moment', () => {
  it('can’t both get 1 visit time', async () => {
    const [slot] = await freeSlots(ctx);
    const both = await Promise.all([1, 2, 3, 4].map((n) => sendApplication(ctx, { slug: 'gravy', form: { ...person(n), slot: slot! }, ip: `10.0.0.${n}` })));
    expect(both.filter((item) => item.visit === 'set')).toHaveLength(1);
    expect(both.filter((item) => item.visit === 'taken')).toHaveLength(3);
    // Everybody's application is saved, also without the time.
    expect(await all.applications(ctx)).toHaveLength(4);
    expect(await ctx.db.select().from(visit)).toHaveLength(1);
    expect(await freeSlots(ctx)).not.toContain(slot);
  });
  it('can’t both move to 1 visit time', async () => {
    const tokens = await Promise.all([1, 2].map(async (n) => (await sendApplication(ctx, { slug: 'gravy', form: person(n), ip })).token!));
    const [, slot] = await freeSlots(ctx);
    const result = await Promise.allSettled(tokens.map((token) => setVisit(ctx, { token, slot: slot!, ip })));
    expect([count(result, 'fulfilled'), count(result, 'rejected')]).toEqual([1, 1]);
  });
  it('can’t both take the last place in a shift', async () => {
    await fillShifts(ctx);
    const free = (await shiftsBetween(ctx, '2026-05-15', '2026-06-01')).find((row) => row.places - row.taken === 1)!;
    const result = await Promise.allSettled([1, 2, 3].map((n) => joinShift(ctx, { shiftId: free.id, form: person(n), ip })));
    expect([count(result, 'fulfilled'), count(result, 'rejected')]).toEqual([1, 2]);
    expect(await ctx.db.select().from(signup).where(eq(signup.shiftId, free.id))).toHaveLength(free.places);
    // The 2 who didn’t get it left nothing behind.
    expect((await ctx.db.select().from(volunteer)).filter((row) => !row.id.startsWith('sample-'))).toHaveLength(1);
  });
  it('can’t put 2 holds on 1 animal', async () => {
    const [a, b] = [await hire(ctx, 'staff', 'staff'), await hire(ctx, 'owner', 'owner')];
    const id = 'sample-gravy';
    const result = await Promise.all([as(a, 'animal.status', { id, from: 'available', to: 'hold' }), as(b, 'animal.status', { id, from: 'available', to: 'hold' })]);
    expect(result.filter((item) => item.ok)).toHaveLength(1);
    expect(result.find((item) => !item.ok)).toMatchObject({ code: 'conflict' });
    const log = await ctx.db.select().from(change).where(eq(change.animalId, id));
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ what: 'status', from: 'available', to: 'hold' });
    expect(['staff', 'owner']).toContain(log[0]!.by);
    expect(log[0]!.at.getTime()).toBe(ctx.now.getTime());
  });
  it('can’t give 1 medicine 2 times', async () => {
    const staff = await hire(ctx, 'staff');
    const result = await Promise.all([1, 2].map(() => as(staff, 'medicine.given', { animalId: 'sample-gravy', start: 420 })));
    expect(result.filter((item) => item.ok)).toHaveLength(1);
  });
  it('can’t use 1 invitation 2 times', async () => {
    const owner = await hire(ctx, 'owner');
    const { link } = await must(owner, 'people.invite', { email: 'new@staff.example', role: 'staff' });
    const token = link.split('/').pop()!;
    let n = 0;
    const make = async (email: string) => {
      const id = `made-${++n}`;
      await ctx.db.insert(user).values({ id, name: 'New', email, createdAt: ctx.now, updatedAt: ctx.now });
      return { id };
    };
    const result = await Promise.allSettled([acceptInvitation(ctx, token, make), acceptInvitation(ctx, token, make)]);
    expect(count(result, 'fulfilled')).toBe(1);
    await expect(acceptInvitation(ctx, token, make)).rejects.toThrow(/used/);
  });
});

/** Every staff function, with an input that works, and who may use it. This
 * list has to be complete: a new function without a line here fails. */
const CALLS: { [K in OpName]: { needs: Capability; input: OpInput<K> } } = {
  me: { needs: 'any', input: {} },
  today: { needs: 'any', input: {} },
  'animal.list': { needs: 'animals', input: {} },
  'animal.get': { needs: 'animals', input: { id: 'sample-gravy' } },
  'animal.save': {
    needs: 'animals',
    input: { name: 'Test', species: 'dog', breed: '', sex: '', bornOn: '2025-01-01', weight: '', shoulderIn: 0, standsCm: 50, faces: 'left', line: '', story: '', energy: 2, aloneHours: 4, feeDollars: 0, day: [], fit: { kidsFrom: null, kidsWhy: '', dogs: 'ask', dogsWhy: '', cats: 'ask', catsWhy: '', yard: 'no', experience: false } }
  },
  'animal.status': { needs: 'animals', input: { id: 'sample-gravy', from: 'available', to: 'hold' } },
  'animal.note': { needs: 'animals', input: { animalId: 'sample-gravy', kind: 'medical', body: 'x' } },
  'medicine.given': { needs: 'animals', input: { animalId: 'sample-gravy', start: 420 } },
  'photo.add': { needs: 'animals', input: { animalId: 'sample-gravy', kind: 'share', alt: '', width: 1200, height: 630, files: [{ suffix: '.jpg', body: new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 0]).buffer }] } },
  'photo.remove': { needs: 'animals', input: { animalId: 'sample-gravy', src: '/animals/gravy/1' } },
  'needs.get': { needs: 'animals', input: {} },
  'needs.save': { needs: 'animals', input: { needs: [{ label: 'Towels', amount: '3' }] } },
  'request.list': { needs: 'requests', input: {} },
  'request.animal': { needs: 'requests', input: { animalId: 'sample-gravy' } },
  'request.note': { needs: 'requests', input: { applicationId: 'APP', body: 'x' } },
  slots: { needs: 'requests', input: {} },
  'request.visit': { needs: 'requests', input: { applicationId: 'APP', slot: '2026-05-16T11:00' } },
  'request.answer': { needs: 'requests', input: { applicationId: 'APP', yes: true, answer: 'Yes' } },
  'foster.answer': { needs: 'requests', input: { id: 'FOSTER', yes: true, answer: 'Yes' } },
  'shift.week': { needs: 'shifts', input: { from: '2026-05-14' } },
  'shift.set': { needs: 'shifts', input: { id: '2026-05-16-morning', places: 6 } },
  'shift.remove': { needs: 'shifts', input: { signupId: 'SIGNUP' } },
  'people.list': { needs: 'people', input: {} },
  'people.invite': { needs: 'people', input: { email: 'a@b.example', role: 'lead' } },
  'people.uninvite': { needs: 'people', input: { id: 'nobody' } },
  'people.role': { needs: 'people', input: { userId: 'u-spare', role: 'staff' } },
  'people.remove': { needs: 'people', input: { userId: 'u-spare' } },
  'export.animals': { needs: 'animals', input: {} },
  'export.requests': { needs: 'requests', input: {} },
  'export.shifts': { needs: 'shifts', input: {} }
};

describe('who may do what', () => {
  it('has a line for every function', () => expect(Object.keys(CALLS).sort()).toEqual(Object.keys(ops).sort()));

  for (const name of Object.keys(CALLS) as OpName[])
    it(name, async () => {
      const { needs, input } = CALLS[name];
      expect(ops[name].can).toBe(needs);
      await fillShifts(ctx);
      await sendApplication(ctx, { slug: 'gravy', form: form(), ip });
      await sendFoster(ctx, { form: { ...form(), who: 'Any dog', howlong: '2 weeks' }, ip });
      await joinShift(ctx, { shiftId: '2026-05-16-morning', form: form(), ip }).catch(() => undefined);
      const [app] = await all.applications(ctx);
      const [offer] = await ctx.db.select().from(foster);
      const [place] = await ctx.db.select().from(signup);
      const real = JSON.parse(JSON.stringify(input).replace('APP', app!.id).replace('FOSTER', offer!.id).replace('SIGNUP', place!.id)) as OpInput<typeof name>;
      if (name === 'photo.add') Object.assign(real, { files: (input as OpInput<'photo.add'>).files });
      const actors: Record<Role, Actor> = { owner: await hire(ctx, 'owner'), staff: await hire(ctx, 'staff'), lead: await hire(ctx, 'lead') };
      await hire(ctx, 'staff', 'spare' as 'staff');

      expect(await as(null, name, real)).toMatchObject({ ok: false, code: 'denied' });
      const allowed: Role[] = [];
      for (const role of ['lead', 'staff', 'owner'] as const) {
        const result = await as(actors[role], name, real);
        const denied = !result.ok && result.code === 'denied';
        expect(denied, `${role} and ${name}`).toBe(!can(role, needs));
        if (!denied) allowed.push(role);
        if (allowed.length === 1 && !denied) expect(result.ok, `${name} works: ${result.ok ? '' : result.message}`).toBe(true);
      }
      expect(allowed).toEqual({ any: ['lead', 'staff', 'owner'], animals: ['staff', 'owner'], requests: ['staff', 'owner'], shifts: ['lead', 'owner'], people: ['owner'] }[needs]);
    });

  it('shows each role only its own part of today', async () => {
    const lead = await must(await hire(ctx, 'lead'), 'today', {});
    expect(lead).toMatchObject({ visits: null, applications: null, fosters: null, medicine: null });
    expect(lead.shifts).not.toBeNull();
    const staff = await must(await hire(ctx, 'staff'), 'today', {});
    expect(staff.shifts).toBeNull();
    expect(staff.medicine!.length).toBeGreaterThan(0);
  });
  it('doesn’t know functions that aren’t on the list', async () => {
    const owner = await hire(ctx, 'owner');
    for (const name of ['constructor', '__proto__', 'drop'] as unknown as OpName[]) expect(await as(owner, name, {} as never)).toMatchObject({ ok: false, code: 'missing' });
  });
  it('locks out removed staff at once', async () => {
    const owner = await hire(ctx, 'owner');
    const spare = await hire(ctx, 'staff', 'spare' as 'staff');
    const login = { id: spare.userId, name: 'spare', email: spare.email, emailVerified: true };
    await ctx.db.insert(session).values({ id: 's1', token: 't', userId: spare.userId, expiresAt: later(ctx, DAY).now, createdAt: ctx.now, updatedAt: ctx.now });
    expect((await actorFor(ctx, login))?.role).toBe('staff');
    await must(owner, 'people.remove', { userId: spare.userId });
    expect(await actorFor(ctx, login)).toBeNull();
    expect(await ctx.db.select().from(session)).toHaveLength(0);
  });
  it('follows a new role at once, and always keeps 1 owner', async () => {
    const owner = await hire(ctx, 'owner');
    const spare = await hire(ctx, 'staff', 'spare' as 'staff');
    await must(owner, 'people.role', { userId: spare.userId, role: 'lead' });
    expect((await actorFor(ctx, { id: spare.userId, name: '', email: spare.email, emailVerified: true }))?.role).toBe('lead');
    expect(await as(owner, 'people.remove', { userId: owner.userId })).toMatchObject({ ok: false, code: 'conflict' });
    expect(await as(owner, 'people.role', { userId: owner.userId, role: 'staff' })).toMatchObject({ ok: false, code: 'conflict' });
  });
  it('makes the first owner only after the address is confirmed, 1 time', async () => {
    const email = shelter.ownerEmail;
    await ctx.db.insert(user).values({ id: 'first', name: 'First', email, createdAt: ctx.now, updatedAt: ctx.now });
    expect(await maySignUp(ctx, email)).toBe(true);
    expect(await maySignUp(ctx, 'stranger@example.com')).toBe(false);
    expect(await actorFor(ctx, { id: 'first', name: 'First', email, emailVerified: false })).toBeNull();
    expect((await actorFor(ctx, { id: 'first', name: 'First', email, emailVerified: true }))?.role).toBe('owner');
    expect(await maySignUp(ctx, email)).toBe(false);
    await ctx.db.insert(user).values({ id: 'other', name: 'Other', email: 'other@example.com', createdAt: ctx.now, updatedAt: ctx.now });
    expect(await actorFor(ctx, { id: 'other', name: 'Other', email: 'other@example.com', emailVerified: true })).toBeNull();
    expect(await ctx.db.select().from(staffMember)).toHaveLength(1);
  });
  it('ends an invitation after 7 days, and keeps only a hash of it', async () => {
    const owner = await hire(ctx, 'owner');
    const { link } = await must(owner, 'people.invite', { email: 'late@staff.example', role: 'staff' });
    const token = link.split('/').pop()!;
    const [row] = await ctx.db.select().from(invitation);
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row!.tokenHash).toBe(await sha256(token));
    expect(await readInvitation(later(ctx, 7 * DAY - 1000), token)).toMatchObject({ role: 'staff' });
    expect(await readInvitation(later(ctx, 7 * DAY + 1000), token)).toBeNull();
    expect(await maySignUp(later(ctx, 8 * DAY), 'late@staff.example')).toBe(false);
  });
});

describe('private things', () => {
  async function fillWithSecrets() {
    const staff = await hire(ctx, 'staff');
    const { token } = await sendApplication(ctx, { slug: 'gravy', form: { ...form(), slot: (await freeSlots(ctx))[0]! }, ip });
    await sendFoster(ctx, { form: { ...form(), who: 'Any dog', howlong: '2 weeks', notes: SECRET.reason }, ip });
    await fillShifts(ctx);
    const open = (await shiftsBetween(ctx, '2026-05-15', '2026-06-01')).find((row) => row.taken < row.places)!;
    await joinShift(ctx, { shiftId: open.id, form: { ...form(), about: SECRET.reason }, ip });
    await must(staff, 'animal.note', { animalId: 'sample-gravy', kind: 'medical', body: 'SECRET-MEDICAL heart murmur' });
    await must(staff, 'animal.note', { animalId: 'sample-gravy', kind: 'staff', body: 'SECRET-STAFF bites Bob' });
    const [app] = await all.applications(ctx);
    await must(staff, 'request.note', { applicationId: app!.id, body: 'SECRET-NOTE not sure' });
    return { staff, token: token!, app: app! };
  }
  const HIDDEN = [...Object.values(SECRET), 'SECRET', 'heldFor', 'held_for', '@staff.example', '@volunteer.example', 'openKey', 'tokenHash'];
  const clean = (value: unknown) => {
    const text = JSON.stringify(value);
    for (const word of HIDDEN) expect(text, word).not.toContain(word);
  };
  it('are in nothing a public page gets', async () => {
    const { token, app, staff } = await fillWithSecrets();
    await must(staff, 'animal.status', { id: 'sample-gravy', from: 'available', to: 'hold', applicationId: app.id });
    const everything = {
      floor: await floor(ctx),
      status: await floorStatus(ctx),
      gravy: await animalBySlug(ctx, 'gravy'),
      home: await wentHome(ctx),
      needs: await needs(ctx),
      shifts: await shiftsBetween(ctx, '2026-05-14', '2026-06-14'),
      slots: await freeSlots(ctx),
      sitemap: await sitemapSlugs(ctx)
    };
    clean(everything);
    expect(JSON.stringify(everything)).not.toContain(token);
    expect(JSON.stringify(everything)).not.toContain(app.id);
  });
  it('public animals have exactly these fields', async () => {
    expect(Object.keys((await animalBySlug(ctx, 'gravy'))!).sort()).toEqual(
      ['adoptedAt', 'aloneHours', 'arrivedOn', 'bornOn', 'breed', 'count', 'cutout', 'day', 'energy', 'face', 'faces', 'feeDollars', 'fit', 'id', 'line', 'name', 'photos', 'resident', 'sex', 'share', 'shoulderIn', 'slug', 'species', 'standsCm', 'status', 'story', 'weight', 'wentTo'].sort()
    );
  });
  it('don’t show staff’s notes and reasons to the applicant', async () => {
    const { staff, token, app } = await fillWithSecrets();
    await must(staff, 'request.answer', { applicationId: app.id, yes: false, reason: 'other', detail: 'SECRET-WHY too loud', answer: 'A kind letter.' });
    const text = JSON.stringify(await requestByToken(ctx, token));
    expect(text).toContain('A kind letter.');
    for (const word of ['SECRET-WHY', 'SECRET-NOTE', 'SECRET-MEDICAL', 'SECRET-STAFF', 'answeredBy']) expect(text).not.toContain(word);
    expect(JSON.stringify(sent)).not.toMatch(/SECRET-(WHY|NOTE|MEDICAL|STAFF)/);
  });
  it('only open with the right link', async () => {
    await fillWithSecrets();
    for (const bad of ['', 'x', newToken(), "' OR 1=1 --", null, { $ne: 1 }]) {
      expect(await requestByToken(ctx, bad)).toBeNull();
      expect(await myShifts(ctx, bad)).toBeNull();
    }
    expect(newToken()).toMatch(/^[\w-]{22}$/); // 22 characters of base64 hold 128 bits.
    expect(new Set(Array.from({ length: 500 }, newToken)).size).toBe(500);
  });
  it('stay out of errors', async () => {
    const staff = await hire(ctx, 'staff');
    const broken = { ...ctx, files, db: new Proxy(ctx.db, { get: () => () => { throw new Error(`boom ${SECRET.email} SELECT * FROM user`); } }) as Ctx['db'] };
    const result = await runStaff(broken, staff, 'request.list', {});
    expect(result).toMatchObject({ ok: false, code: 'error' });
    expect(JSON.stringify(result)).not.toMatch(/boom|SELECT|example\.com/);
  });
  it('don’t come out of the photo address', async () => {
    expect(await storedPhoto(ctx, 'sample-gravy-p0')).toBe(false);
    expect(await storedPhoto(ctx, '../secrets')).toBe(false);
  });
});

describe('the same application again', () => {
  it('changes the first one', async () => {
    const first = await sendApplication(ctx, { slug: 'gravy', form: form({ people: 'Just me' }), ip });
    const again = await sendApplication(ctx, { slug: 'gravy', form: form({ people: 'Me and Pat', token: first.token! }), ip });
    expect([first.kind, again.kind]).toEqual(['created', 'changed']);
    expect(again.token).toBe(first.token);
    const rows = await all.applications(ctx);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.answers!.people).toBe('Me and Pat');
  });
  it('doesn’t give the private link to somebody who only knows the address', async () => {
    await sendApplication(ctx, { slug: 'gravy', form: form(), ip });
    const stranger = await sendApplication(ctx, { slug: 'gravy', form: form({ email: SECRET.email.toUpperCase() }), ip });
    expect(stranger).toMatchObject({ kind: 'changed', token: null });
  });
  it('is 1 row when both arrive in the same moment', async () => {
    await Promise.all([1, 2, 3].map(() => sendApplication(ctx, { slug: 'gravy', form: form(), ip })));
    expect(await all.applications(ctx)).toHaveLength(1);
  });
  it('is a new one for another animal, or after an answer', async () => {
    const { token } = await sendApplication(ctx, { slug: 'gravy', form: form(), ip });
    expect((await sendApplication(ctx, { slug: 'moses', form: form(), ip })).kind).toBe('created');
    await withdraw(ctx, { token: token!, ip });
    expect((await sendApplication(ctx, { slug: 'gravy', form: form(), ip })).kind).toBe('created');
    expect(await all.applications(ctx)).toHaveLength(3);
  });
  it('isn’t possible for somebody who went home, or works here', async () => {
    await expect(sendApplication(ctx, { slug: 'birdie', form: form(), ip })).rejects.toThrow(/went home/);
    await expect(sendApplication(ctx, { slug: 'linda', form: form(), ip })).rejects.toThrow(/works here/);
    await expect(sendApplication(ctx, { slug: 'nobody', form: form(), ip })).rejects.toThrow(/don’t have/);
  });
  it('keeps scripts out', async () => {
    const { token } = await sendApplication(ctx, { slug: 'gravy', form: form({ name: 'Al <script>alert(1)</script>', reason: 'Hi <img src=x onerror=alert(1)> there' }), ip });
    const text = JSON.stringify(await requestByToken(ctx, token)) + JSON.stringify(sent);
    expect(text).not.toMatch(/<script|onerror/i);
  });
  it('doesn’t save anything for a bot', async () => {
    const result = await sendApplication(ctx, { slug: 'gravy', form: form({ website: 'https://spam.example' }), ip });
    expect(result).toMatchObject({ kind: 'quiet', token: null });
    expect(await all.applications(ctx)).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });
});

describe('old details', () => {
  it('are deleted after the days in the config file, when staff opens the list', async () => {
    const staff = await hire(ctx, 'staff');
    const { token } = await sendApplication(ctx, { slug: 'gravy', form: form(), ip });
    await sendApplication(ctx, { slug: 'moses', form: form(), ip });
    const rows = await all.applications(ctx);
    const closed = rows.find((row) => row.token === token)!;
    await must(staff, 'request.note', { applicationId: closed.id, body: 'SECRET-NOTE' });
    await must(staff, 'request.answer', { applicationId: closed.id, yes: false, reason: 'other', detail: `about ${SECRET.name}`, answer: `Hi ${SECRET.name}` });
    const days = shelter.limits.deleteDetailsAfterDays;
    const before = ctx;
    ctx = later(before, days * DAY - 60_000);
    expect((await must(staff, 'request.list', {})).deleted).toBe(0);
    ctx = later(before, days * DAY + 60_000);
    const list = await must(staff, 'request.list', {});
    expect(list.deleted).toBe(1);
    const gone = (await ctx.db.select().from(application).where(eq(application.id, closed.id)))[0]!;
    expect(gone).toMatchObject({ name: null, email: null, phone: null, street: null, city: null, zip: null, answers: null, answer: null, openKey: null, reason: 'Something else' });
    expect(await ctx.db.select().from(note)).toHaveLength(0);
    // The open one stays, and so does the count.
    expect(list.applications).toHaveLength(2);
    expect(list.applications.find((row) => row.id !== closed.id)!.name).toBe(SECRET.name);
    expect(await requestByToken(ctx, token)).toMatchObject({ scrubbed: true, name: null });
  });
});

describe('limits', () => {
  it('stop a visitor after some tries in 1 hour, for each form', async () => {
    const max = shelter.limits.formsPerHour;
    for (let i = 0; i < max; i++) await limit(ctx, 'adopt', ip);
    await expect(limit(ctx, 'adopt', ip)).rejects.toThrow(/more than/);
    await limit(ctx, 'foster', ip);
    await limit(ctx, 'adopt', '198.51.100.1');
    await limit(later(ctx, 3_600_000), 'adopt', ip);
  });
  it('count on every public form', async () => {
    const tooMany = async (work: () => Promise<unknown>) => {
      for (let i = 0; i < 40; i++)
        try {
          await work();
        } catch (error) {
          if (/more than/.test(String(error))) return true;
        }
      return false;
    };
    const token = newToken();
    expect(await tooMany(() => sendApplication(ctx, { slug: 'gravy', form: {}, ip }))).toBe(true);
    expect(await tooMany(() => sendFoster(ctx, { form: {}, ip }))).toBe(true);
    expect(await tooMany(() => joinShift(ctx, { shiftId: 'x', form: {}, ip }))).toBe(true);
    expect(await tooMany(() => setVisit(ctx, { token, slot: '', ip }))).toBe(true);
    expect(await tooMany(() => withdraw(ctx, { token, ip }))).toBe(true);
    expect(await tooMany(() => leaveShift(ctx, { token, shiftId: 'x', ip }))).toBe(true);
    expect(await tooMany(() => swapShift(ctx, { token, from: 'x', to: 'y', ip }))).toBe(true);
    expect(await tooMany(() => setEmails(ctx, { token, on: false, ip }))).toBe(true);
  });
  it('never store an IP address', async () => {
    await limit(ctx, 'adopt', ip);
    const stored = JSON.stringify([await ctx.db.select().from(attempt), await ctx.db.select().from(meta)]);
    expect(stored).not.toContain(ip);
    // A plain hash could be guessed. The salt is new every day.
    expect(stored).not.toContain(await sha256(ip));
  });
  it('send 100 emails a day at most, also when many go at once', async () => {
    const max = shelter.limits.emailsPerDay;
    const taken = await Promise.all(Array.from({ length: max + 20 }, () => takeEmail(ctx)));
    expect(taken.filter(Boolean)).toHaveLength(max);
    expect((await ctx.db.select().from(emailDay))[0]!.count).toBe(max);
    expect(await takeEmail(later(ctx, DAY))).toBe(true);
    // Saved and confirmed on the page, also without an email.
    const result = await sendApplication(ctx, { slug: 'gravy', form: form(), ip });
    expect(result).toMatchObject({ kind: 'created', emailed: false });
    expect(result.token).toBeTruthy();
    expect(sent).toHaveLength(0);
  });
  it('survive an email service that is down', async () => {
    const down = { ...ctx, send: async () => { throw new Error('down'); } };
    expect(await deliver(down, { to: 'a@example.com', subject: '', html: '', text: '' })).toBe(false);
    expect((await sendApplication(down, { slug: 'gravy', form: form(), ip })).token).toBeTruthy();
  });
});

describe('shifts', () => {
  it('fill the plan by themselves, 1 time, and keep changes', async () => {
    await fillShifts(ctx);
    const rows = await ctx.db.select().from(shift);
    expect(rows.length).toBeGreaterThan(60);
    const lead = await hire(ctx, 'lead');
    await must(lead, 'shift.set', { id: rows[5]!.id, places: 9 });
    ctx = later(ctx, DAY);
    await fillShifts(ctx);
    expect((await ctx.db.select().from(shift).where(eq(shift.id, rows[5]!.id)))[0]!.places).toBe(9);
  });
  const pickTwo = async () => {
    const [a, b] = (await shiftsBetween(ctx, '2026-05-15', '2026-06-01')).filter((row) => row.taken < row.places);
    return [a!, b!] as const;
  };
  it('join, swap, leave, and a letter for each', async () => {
    const [a, b] = await pickTwo();
    const { token } = await joinShift(ctx, { shiftId: a.id, form: form(), ip });
    await swapShift(ctx, { token: token!, from: a.id, to: b.id, ip });
    expect((await myShifts(ctx, token))!.shifts.map((row) => row.id)).toEqual([b.id]);
    await leaveShift(ctx, { token: token!, shiftId: b.id, ip });
    expect((await myShifts(ctx, token))!.shifts).toEqual([]);
    expect(sent).toHaveLength(3);
    for (const email of sent) {
      expect(email.text).toContain(`/shifts/${token}/stop`);
      expect(email.html).toContain(`/shifts/${token}/stop`);
    }
  });
  it('keep the old place when the new shift is full', async () => {
    const [a] = await pickTwo();
    const full = (await shiftsBetween(ctx, '2026-05-15', '2026-06-01')).find((row) => row.taken === row.places)!;
    const { token } = await joinShift(ctx, { shiftId: a.id, form: form(), ip });
    await expect(swapShift(ctx, { token: token!, from: a.id, to: full.id, ip })).rejects.toThrow(/filled up/);
    expect((await myShifts(ctx, token))!.shifts.map((row) => row.id)).toEqual([a.id]);
  });
  it('stop the emails when asked', async () => {
    const [a, b] = await pickTwo();
    const { token } = await joinShift(ctx, { shiftId: a.id, form: form(), ip });
    await setEmails(ctx, { token: token!, on: false, ip });
    await joinShift(ctx, { shiftId: b.id, form: { token: token! }, ip });
    expect(sent).toHaveLength(1);
  });
  it('don’t let a stranger change a volunteer', async () => {
    const [a, b] = await pickTwo();
    await joinShift(ctx, { shiftId: a.id, form: form(), ip });
    const stranger = await joinShift(ctx, { shiftId: b.id, form: form({ name: 'Somebody Else' }), ip });
    expect(stranger.token).toBeNull();
    expect((await ctx.db.select().from(volunteer).where(eq(volunteer.email, SECRET.email)))[0]!.name).toBe(SECRET.name);
  });
  it('can’t be joined after they started', async () => {
    await fillShifts(ctx);
    await expect(joinShift(ctx, { shiftId: '2026-05-14-morning', form: form(), ip })).rejects.toThrow();
    expect((await ctx.db.select().from(volunteer).where(eq(volunteer.email, SECRET.email))).length).toBeLessThanOrEqual(1);
  });
});

describe('going home', () => {
  it('leaves an empty place for 1 day, closes the winner, and frees the visits', async () => {
    const staff = await hire(ctx, 'staff');
    const slot = (await freeSlots(ctx))[0]!;
    const mine = await sendApplication(ctx, { slug: 'gravy', form: { ...person(1), slot }, ip });
    await sendApplication(ctx, { slug: 'gravy', form: person(2), ip });
    const [app] = await ctx.db.select().from(application).where(eq(application.token, mine.token!));
    expect(await as(staff, 'animal.status', { id: 'sample-gravy', from: 'available', to: 'adopted', wentTo: ' ' })).toMatchObject({ ok: false, code: 'invalid' });
    const done = await must(staff, 'animal.status', { id: 'sample-gravy', from: 'available', to: 'adopted', wentTo: 'Went to lean on Ruth.', applicationId: app!.id });
    expect(done.waiting).toBe(1);
    expect(await requestByToken(ctx, mine.token)).toMatchObject({ status: 'home', closed: true });
    expect(await freeSlots(ctx)).toContain(slot);
    const place = (await floor(ctx)).find((row) => row.slug === 'gravy')!;
    expect(place).toMatchObject({ status: 'adopted', wentTo: 'Went to lean on Ruth.' });
    ctx = later(ctx, DAY + 1000);
    expect((await floor(ctx)).some((row) => row.slug === 'gravy')).toBe(false);
    // The page stays.
    expect(await animalBySlug(ctx, 'gravy')).toMatchObject({ status: 'adopted' });
    expect((await wentHome(ctx)).some((row) => row.slug === 'gravy')).toBe(true);
  });
  it('writes down who changed what, and when, for every step', async () => {
    const staff = await hire(ctx, 'staff');
    const steps: Status[] = ['available', 'foster', 'notready', 'available', 'hold'];
    for (let i = 1; i < steps.length; i++) await must(staff, 'animal.status', { id: 'sample-gravy', from: steps[i - 1]!, to: steps[i]! });
    const log = await ctx.db.select().from(change).where(eq(change.animalId, 'sample-gravy'));
    expect(log).toHaveLength(4);
    expect(log.every((row) => row.by === 'staff' && row.at.getTime() === ctx.now.getTime())).toBe(true);
  });
  it('frees an animal when the person it was held for steps back', async () => {
    const staff = await hire(ctx, 'staff');
    const { token } = await sendApplication(ctx, { slug: 'gravy', form: form(), ip });
    const [app] = await all.applications(ctx);
    await must(staff, 'animal.status', { id: 'sample-gravy', from: 'available', to: 'hold', applicationId: app!.id });
    await withdraw(ctx, { token: token!, ip });
    expect((await ctx.db.select().from(animal).where(eq(animal.slug, 'gravy')))[0]).toMatchObject({ status: 'available', heldFor: null });
  });
  it('can’t happen to the goat', async () => {
    const owner = await hire(ctx, 'owner');
    expect(await as(owner, 'animal.status', { id: 'sample-linda', from: 'available', to: 'adopted', wentTo: 'Congress' })).toMatchObject({ ok: false });
  });
  it('needs a written reason for a no', async () => {
    const staff = await hire(ctx, 'staff');
    await sendApplication(ctx, { slug: 'gravy', form: form(), ip });
    const [app] = await all.applications(ctx);
    const no = { applicationId: app!.id, yes: false, answer: 'Hi' };
    expect(await as(staff, 'request.answer', no)).toMatchObject({ ok: false, code: 'invalid' });
    expect(await as(staff, 'request.answer', { ...no, reason: 'other' })).toMatchObject({ ok: false, code: 'invalid' });
    expect(await as(staff, 'request.answer', { ...no, reason: 'time', answer: ' ' })).toMatchObject({ ok: false, code: 'invalid' });
    expect(await as(staff, 'request.answer', { ...no, reason: 'time' })).toMatchObject({ ok: true });
    expect(await as(staff, 'request.answer', { ...no, reason: 'time' })).toMatchObject({ ok: false, code: 'conflict' });
  });
});

describe('photos', () => {
  const bytes = (...parts: Array<number[] | string>) => new Uint8Array(parts.flatMap((part) => (typeof part === 'string' ? [...part].map((char) => char.charCodeAt(0)) : part))).buffer;
  it('are JPEG, PNG, or WebP, whatever the name says', () => {
    expect(checkImage(bytes([0xff, 0xd8, 0xff, 0xda, 0, 0]))).toBe('image/jpeg');
    expect(checkImage(bytes('RIFF', [4, 0, 0, 0], 'WEBP'))).toBe('image/webp');
    for (const bad of ['<svg onload=alert(1)>', 'GIF89a......', '<!doctype html>', '%PDF-1.7....']) expect(() => checkImage(bytes(bad))).toThrow(/JPEG, PNG, and WebP/);
  });
  it('are 10 MB at most', () => {
    const big = new Uint8Array(shelter.limits.photoBytes + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect(() => checkImage(big.buffer)).toThrow(/10 MB/);
  });
  it('don’t say where they were taken', () => {
    expect(() => checkImage(bytes([0xff, 0xd8, 0xff, 0xe1, 0, 8], 'Exif', [0, 0]))).toThrow(/where it was taken/);
    expect(() => checkImage(bytes('RIFF', [40, 0, 0, 0], 'WEBP', 'EXIF', [4, 0, 0, 0, 1, 2, 3, 4]))).toThrow(/where it was taken/);
    expect(() => checkImage(bytes([0x89], 'PNG', [13, 10, 26, 10, 0, 0, 0, 4], 'eXIf', [1, 2, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0]))).toThrow(/where it was taken/);
  });
  it('go out of Storage when staff takes them out', async () => {
    const staff = await hire(ctx, 'staff');
    files.kept.clear();
    const body = bytes('RIFF', [4, 0, 0, 0], 'WEBP');
    const { src } = await must(staff, 'photo.add', { animalId: 'sample-butter', kind: 'photo', alt: 'Butter', width: 10, height: 10, files: ['-480.webp', '-960.webp', '-1600.webp'].map((suffix) => ({ suffix, body })) });
    expect(files.kept.size).toBe(3);
    expect(await storedPhoto(ctx, src.split('/').pop()!)).toBe(true);
    await must(staff, 'photo.remove', { animalId: 'sample-butter', src });
    expect(files.kept.size).toBe(0);
    expect(await storedPhoto(ctx, src.split('/').pop()!)).toBe(false);
  });
});

describe('needs', () => {
  it('show up as staff wrote them, also when the list is empty', async () => {
    const staff = await hire(ctx, 'staff');
    expect((await needs(ctx)).length).toBe(shelter.needsToday.length);
    await must(staff, 'needs.save', { needs: [{ label: 'Kitten food <b>', amount: '12 bags' }] });
    expect((await needs(ctx)).map(({ label, amount }) => ({ label, amount }))).toEqual([{ label: 'Kitten food', amount: '12 bags' }]);
    await must(staff, 'needs.save', { needs: [] });
    expect(await ctx.db.select().from(need)).toHaveLength(0);
    expect(addDays('2026-05-31', 1)).toBe('2026-06-01');
  });
});
