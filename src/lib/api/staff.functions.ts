import { createServerFn } from '@tanstack/react-start';
import { getRequest, setResponseHeaders } from '@tanstack/react-start/server';
import { currentActor, files, fromHere, ipOf, makeCtx } from '~/server/context';
import { cleanLine } from '~/domain/text';
import { limit, newToken, Problem } from '~/server/core';
import { db } from '~/db';
import { acceptInvitation, actorFor, maySignUp, readInvitation } from '~/server/members';
import { runStaff, toResult, type OpInput, type OpName, type OpOutput, type StaffResult } from '~/server/staff';
import { shelter } from '~/shelter.config';
import { auth } from '~/lib/auth';

const NO_STORE = new Headers({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' });

/** Who is signed in, for the page guard. The guard is only for show: every
 * staff function checks the role again. */
export const getStaff = createServerFn({ method: 'GET' }).handler(async () => {
  setResponseHeaders(NO_STORE);
  const session = await auth.api.getSession({ headers: getRequest().headers });
  if (!session) return null;
  const actor = await actorFor({ db, now: new Date() }, session.user);
  return { name: session.user.name, role: actor?.role ?? null };
});

/** Every staff function goes through here and through `runStaff`. */
export const staffCall = createServerFn({ method: 'POST', strict: false })
  .validator((input: { op: string; input: unknown } | FormData) => input)
  .handler(async ({ data }): Promise<StaffResult<unknown>> => {
    setResponseHeaders(NO_STORE);
    const request = getRequest();
    try {
      if (!fromHere(request)) throw new Problem('That didn’t come from this site.', 'denied');
      const actor = await currentActor(request);
      const ctx = { ...makeCtx(request), files };
      if (!(data instanceof FormData)) {
        const { op, input } = data as { op: OpName; input: never };
        return await runStaff(ctx, actor, op, input);
      }
      const uploads = data.getAll('file').filter((file): file is File => file instanceof File);
      return await runStaff(ctx, actor, 'photo.add', {
        animalId: String(data.get('animalId')),
        kind: String(data.get('kind')) as 'photo',
        alt: String(data.get('alt') ?? ''),
        width: Number(data.get('width')),
        height: Number(data.get('height')),
        files: await Promise.all(uploads.map(async (file) => ({ suffix: file.name, body: await file.arrayBuffer() })))
      });
    } catch (error) {
      return toResult(error);
    }
  });

export async function callStaff<K extends OpName>(op: K, input: OpInput<K>): Promise<StaffResult<OpOutput<K>>> {
  return (await staffCall({ data: { op, input } })) as StaffResult<OpOutput<K>>;
}

export const getInvitation = createServerFn({ method: 'GET' })
  .validator((input: { token: string }) => ({ token: String(input.token) }))
  .handler(async ({ data }) => {
    setResponseHeaders(NO_STORE);
    return readInvitation(makeCtx(getRequest()), data.token);
  });

export const joinStaff = createServerFn({ method: 'POST' })
  .validator((input: { token: string; name: string; password: string }) => ({
    token: String(input.token),
    name: cleanLine(input.name, 80),
    password: String(input.password)
  }))
  .handler(async ({ data }) => {
    const request = getRequest();
    try {
      if (!fromHere(request)) throw new Problem('That didn’t come from this site.', 'denied');
      const ctx = makeCtx(request);
      await limit(ctx, 'join', ipOf(request));
      if (!data.name) throw new Problem('Tell us your name.', 'invalid', { name: 'Tell us your name.' });
      if (data.password.length < 10) throw new Problem('Use 10 characters or more.', 'invalid', { password: 'Use 10 characters or more.' });
      const joined = await acceptInvitation(ctx, data.token, async (email) => {
        const { user } = await auth.api.signUpEmail({ body: { email, name: data.name, password: data.password } });
        return { id: user.id };
      });
      return { ok: true as const, data: joined };
    } catch (error) {
      return toResult(error);
    }
  });

const isOwnerAddress = (email: string) => email.trim().toLowerCase() === shelter.ownerEmail.toLowerCase();

/** 1st step for the first owner: a code to the address in the config file. The
 * answer is the same for every address, so this doesn't tell who the owner is. */
export const startOwner = createServerFn({ method: 'POST' })
  .validator((input: { email: string }) => ({ email: String(input.email).trim().toLowerCase().slice(0, 160) }))
  .handler(async ({ data }) => {
    const request = getRequest();
    try {
      if (!fromHere(request)) throw new Problem('That didn’t come from this site.', 'denied');
      const ctx = makeCtx(request);
      await limit(ctx, 'sign-in', ipOf(request), shelter.limits.signInsPerHour);
      if (isOwnerAddress(data.email) && (await maySignUp(ctx, data.email))) {
        // Nobody knows this password. The real 1 is set with the code.
        await auth.api
          .signUpEmail({ body: { email: data.email, name: 'Owner', password: `${newToken()}${newToken()}` } })
          .catch(() => undefined);
        await auth.api.sendVerificationOTP({ body: { email: data.email, type: 'email-verification' } });
      }
      return { ok: true as const };
    } catch (error) {
      return toResult(error);
    }
  });

export const confirmOwner = createServerFn({ method: 'POST' })
  .validator((input: { email: string; code: string; name: string; password: string }) => ({
    email: String(input.email).trim().toLowerCase(),
    otp: String(input.code),
    name: cleanLine(input.name, 80),
    password: String(input.password).slice(0, 128)
  }))
  .handler(async ({ data }) => {
    const request = getRequest();
    const WRONG = 'That code isn’t right, or it’s too old. After 3 wrong tries, ask for a new code.';
    try {
      if (!fromHere(request)) throw new Problem('That didn’t come from this site.', 'denied');
      const ctx = makeCtx(request);
      await limit(ctx, 'sign-in', ipOf(request), shelter.limits.signInsPerHour);
      if (!data.name) throw new Problem('Tell us your name.');
      if (data.password.length < 10) throw new Problem('Use 10 characters or more.');
      if (!isOwnerAddress(data.email) || !(await maySignUp(ctx, data.email))) throw new Problem(WRONG);
      const { email, otp } = data;
      await auth.api.checkVerificationOTP({ body: { email, otp, type: 'email-verification' } }).catch(() => {
        throw new Problem(WRONG);
      });
      // The password first, then the confirmation, so an account is never
      // open with a password from somebody else.
      const inside = await auth.$context;
      const found = await inside.internalAdapter.findUserByEmail(email);
      if (!found) throw new Problem(WRONG);
      await inside.internalAdapter.updatePassword(found.user.id, await inside.password.hash(data.password));
      await inside.internalAdapter.updateUser(found.user.id, { name: data.name });
      await auth.api.verifyEmailOTP({ body: { email, otp } }).catch(() => {
        throw new Problem(WRONG);
      });
      return { ok: true as const };
    } catch (error) {
      return toResult(error);
    }
  });
