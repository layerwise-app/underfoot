import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/d1';
import { application, animal, staffMember, user, volunteer } from '~/db/schema';
import { ADOPT_STEPS } from '~/domain/forms';
import type { Role } from '~/domain/types';
import type { Ctx, Email } from '~/server/core';
import { forgetSample } from '~/server/sample';
import { forgetShifts } from '~/server/shifts';
import type { Actor, Files } from '~/server/staff';

/** A real SQLite database with the real migrations, behind the same small
 * API that D1 has. */
function d1(db: DatabaseSync) {
  class Statement {
    constructor(readonly text: string, readonly values: unknown[] = []) {}
    bind(...values: unknown[]) {
      return new Statement(this.text, values.map((value) => (typeof value === 'boolean' ? Number(value) : value)));
    }
    go() {
      const statement = db.prepare(this.text);
      return { success: true, meta: {}, results: statement.all(...(this.values as never[])) };
    }
    async all() {
      return this.go();
    }
    async run() {
      return this.go();
    }
    async raw() {
      const statement = db.prepare(this.text);
      statement.setReturnArrays(true);
      return statement.all(...(this.values as never[]));
    }
    async first() {
      return this.go().results[0] ?? null;
    }
  }
  return {
    prepare: (text: string) => new Statement(text),
    // All or nothing, like D1.
    async batch(statements: Statement[]) {
      db.exec('BEGIN');
      try {
        const results = statements.map((statement) => statement.go());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
}

/** Thursday, May 14, 2026, 10 AM in Tulsa. */
export const NOW = new Date('2026-05-14T15:00:00Z');
export const later = (ctx: Ctx, ms: number): Ctx => ({ ...ctx, now: new Date(ctx.now.getTime() + ms) });
export const DAY = 86_400_000;

export async function open({ sample = true } = {}) {
  forgetSample();
  forgetShifts();
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const folder of readdirSync('drizzle').sort())
    if (/^\d/.test(folder))
      for (const part of readFileSync(`drizzle/${folder}/migration.sql`, 'utf8').split('--> statement-breakpoint')) sqlite.exec(part);
  const sent: Email[] = [];
  const ctx: Ctx = {
    db: drizzle(d1(sqlite) as never) as unknown as Ctx['db'],
    now: NOW,
    origin: 'https://underfoot.test',
    send: async (email) => {
      sent.push(email);
      return { ok: true };
    }
  };
  if (sample) await (await import('~/server/sample')).syncSample(ctx);
  return { ctx, sent, sqlite };
}

export const files: Files & { kept: Map<string, string> } = (() => {
  const kept = new Map<string, string>();
  return {
    kept,
    put: async (key: string, _body: ArrayBuffer, type: string) => void kept.set(key, type),
    remove: async (keys: string[]) => keys.forEach((key) => kept.delete(key))
  };
})();

export async function hire(ctx: Ctx, role: Role, name = role): Promise<Actor> {
  const id = `u-${name}`;
  const email = `${name}@staff.example`;
  await ctx.db.insert(user).values({ id, name, email, emailVerified: true, createdAt: ctx.now, updatedAt: ctx.now });
  await ctx.db.insert(staffMember).values({ userId: id, role, createdAt: ctx.now });
  return { userId: id, name, email, role };
}

/** Words that must never show up on a public page. */
export const SECRET = { name: 'Zebulon Quackenbush', email: 'zq-secret@example.com', phone: '(918) 555-0666', street: '99 Hidden Hollow Ln', reason: 'SECRET-REASON because of the garden' };

export function form(change: Record<string, string> = {}): Record<string, string> {
  return {
    ...Object.fromEntries(ADOPT_STEPS.flatMap((step) => step.fields).map((field) => [field.name, field.options?.[0]?.value ?? 'Fine, thanks'])),
    name: SECRET.name,
    email: SECRET.email,
    phone: SECRET.phone,
    street: SECRET.street,
    city: 'Tulsa',
    zip: '74110',
    reason: SECRET.reason,
    ...change
  };
}
export const person = (n: number) => form({ name: `Person ${n}`, email: `person${n}@example.com` });

export const all = {
  applications: (ctx: Ctx) => ctx.db.select().from(application),
  animals: (ctx: Ctx) => ctx.db.select().from(animal),
  volunteers: (ctx: Ctx) => ctx.db.select().from(volunteer)
};
