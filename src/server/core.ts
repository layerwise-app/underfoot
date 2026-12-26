import { sql } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { shelter } from '../shelter.config';
import { attempt, emailDay, meta } from '../db/schema';
import { localDate } from '../domain/dates';

export type Db = DrizzleD1Database;

export type Email = { to: string; subject: string; html: string; text: string };

/** Everything the rules need from the outside, so tests can bring their own. */
export type Ctx = {
  db: Db;
  now: Date;
  /** Address of the site, without a slash at the end. */
  origin: string;
  send: (email: Email) => Promise<{ ok: boolean; code?: string }>;
};

/** A problem the person can read and act on. Anything else stays inside. */
export class Problem extends Error {
  constructor(
    message: string,
    readonly code: 'conflict' | 'missing' | 'denied' | 'invalid' | 'limit' = 'invalid',
    readonly fields: Record<string, string> = {}
  ) {
    super(message);
  }
}

/** 128 random bits, safe in an address. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
export const isToken = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{22}$/.test(value);

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const newId = () => crypto.randomUUID();
export const seconds = (at: Date) => Math.floor(at.getTime() / 1000);

export async function getMeta(ctx: Ctx, key: string): Promise<string | null> {
  const rows = await ctx.db.select({ value: meta.value }).from(meta).where(sql`${meta.key} = ${key}`);
  return rows[0]?.value ?? null;
}
export const setMeta = (ctx: Ctx, key: string, value: string) =>
  ctx.db
    .insert(meta)
    .values({ key, value })
    .onConflictDoUpdate({ target: meta.key, set: { value } });

/** A random salt for today. Yesterday's hashes can't be matched to anybody. */
async function dailySalt(ctx: Ctx): Promise<string> {
  const key = `salt:${localDate(ctx.now)}`;
  await ctx.db.insert(meta).values({ key, value: newToken() }).onConflictDoNothing();
  return (await getMeta(ctx, key)) ?? key;
}

/** Counts a try. Throws when this visitor has had enough for the hour. */
export async function limit(ctx: Ctx, form: string, ip: string, max = shelter.limits.formsPerHour) {
  const hour = Math.floor(ctx.now.getTime() / 3_600_000);
  const key = (await sha256(`${await dailySalt(ctx)}|${form}|${ip}`)).slice(0, 32);
  const [row] = await ctx.db
    .insert(attempt)
    .values({ key, hour, count: 1 })
    .onConflictDoUpdate({
      target: [attempt.key, attempt.hour],
      set: { count: sql`${attempt.count} + 1` }
    })
    .returning({ count: attempt.count });
  if (row && row.count === 1) {
    await ctx.db.delete(attempt).where(sql`${attempt.hour} < ${hour - 24}`);
    await ctx.db.delete(meta).where(
      sql`${meta.key} LIKE 'salt:%' AND ${meta.key} < ${`salt:${localDate(new Date(ctx.now.getTime() - 86_400_000))}`}`
    );
  }
  if ((row?.count ?? 0) > max)
    throw new Problem(
      `That was more than ${max} tries in 1 hour. Please wait a bit, or call ${shelter.contact.phone}.`,
      'limit'
    );
}

/** Takes 1 of today's emails. False when all of them are used up. */
export async function takeEmail(ctx: Pick<Ctx, 'db' | 'now'>): Promise<boolean> {
  const rows = await ctx.db
    .insert(emailDay)
    .values({ day: localDate(ctx.now), count: 1 })
    .onConflictDoUpdate({
      target: emailDay.day,
      set: { count: sql`${emailDay.count} + 1` },
      setWhere: sql`${emailDay.count} < ${shelter.limits.emailsPerDay}`
    })
    .returning({ count: emailDay.count });
  return rows.length === 1;
}

/** Sends an email if there is 1 left today. Never throws: what the person did
 * is already saved, and the page tells them whether the email went out. */
export async function deliver(ctx: Ctx, email: Email): Promise<boolean> {
  try {
    // Made-up addresses in the sample would only bounce.
    if (import.meta.env?.PROD && /[@.]example(\.(com|org|net))?$/i.test(email.to)) return false;
    if (!(await takeEmail(ctx))) {
      console.warn('[email] the daily limit is used up');
      return false;
    }
    const result = await ctx.send(email);
    if (!result.ok) console.warn(`[email] not sent: ${result.code ?? 'unknown'}`);
    return result.ok;
  } catch {
    console.warn('[email] not sent');
    return false;
  }
}
