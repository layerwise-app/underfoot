import { env } from 'cloudflare:workers';
import { getRequest } from '@tanstack/react-start/server';
import { db } from '~/db';
import { auth } from '~/lib/auth';
import { site } from '~/lib/site';
import type { Ctx } from './core';
import { Problem } from './core';
import { actorFor } from './members';
import type { Actor, Files } from './staff';

export function makeCtx(request: Request = getRequest()): Ctx {
  return {
    db,
    now: new Date(),
    origin: (site.url || new URL(request.url).origin).replace(/\/$/, ''),
    send: async (email) => {
      const { error } = await env.EMAIL.send(email);
      return error ? { ok: false, code: error.code } : { ok: true };
    }
  };
}

export const files: Files = {
  put: async (key, body, contentType) => {
    try {
      await env.STORAGE.put(key, body, { contentType });
    } catch (error) {
      const text = error instanceof Error ? error.message : '';
      if (text.startsWith('StorageQuotaExceeded'))
        throw new Problem('Photo storage is full. Take out some old photos first.', 'limit');
      if (text.startsWith('FileTooLarge')) throw new Problem('That photo is too big.', 'limit');
      throw error;
    }
  },
  remove: (keys) => env.STORAGE.delete(keys)
};

/** Used only as part of a salted hash for the rate limits. */
export const ipOf = (request: Request) => request.headers.get('cf-connecting-ip') ?? 'local';

/** Forms and staff actions only count when they come from this site. */
export function fromHere(request: Request): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite === 'cross-site') return false;
  const origin = request.headers.get('origin');
  if (!origin || origin === 'null') return fetchSite === 'same-origin' || fetchSite === null;
  return origin === new URL(request.url).origin || new URL(origin).host === request.headers.get('host');
}

export async function currentActor(request: Request = getRequest()): Promise<Actor | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  return actorFor({ db, now: new Date() }, session?.user);
}
