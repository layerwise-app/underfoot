import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { shelter } from '../shelter.config';
import { invitation, staffMember, user } from '../db/schema';
import { isToken, Problem, seconds, sha256, type Ctx } from './core';
import type { Actor } from './staff';

type SessionUser = { id: string; name: string; email: string; emailVerified: boolean };

/** Who this is on the staff side, read from the database on every request, so
 * a removed person is out at once. */
export async function actorFor(ctx: Pick<Ctx, 'db' | 'now'>, who: SessionUser | null | undefined): Promise<Actor | null> {
  if (!who?.emailVerified) return null;
  const read = () =>
    ctx.db
      .select({ role: staffMember.role, removedAt: staffMember.removedAt })
      .from(staffMember)
      .where(eq(staffMember.userId, who.id));
  let [row] = await read();
  if (!row && who.email.toLowerCase() === shelter.ownerEmail.toLowerCase()) {
    // The first owner: the confirmed address in the config file, once.
    await ctx.db.run(sql`INSERT INTO staff_member (user_id, role, created_at)
      SELECT ${who.id}, 'owner', ${seconds(ctx.now)} WHERE NOT EXISTS (SELECT 1 FROM staff_member WHERE role = 'owner')`);
    [row] = await read();
  }
  if (!row || row.removedAt) return null;
  return { userId: who.id, name: who.name, email: who.email, role: row.role };
}

const open = (ctx: Pick<Ctx, 'now'>) => and(isNull(invitation.usedAt), gt(invitation.expiresAt, ctx.now));

/** Accounts exist for the first owner and for invited people, nobody else. */
export async function maySignUp(ctx: Pick<Ctx, 'db' | 'now'>, email: string): Promise<boolean> {
  const address = email.trim().toLowerCase();
  if (address === shelter.ownerEmail.toLowerCase()) {
    const owners = await ctx.db.select({ id: staffMember.userId }).from(staffMember).where(eq(staffMember.role, 'owner'));
    return owners.length === 0;
  }
  const rows = await ctx.db.select({ id: invitation.id }).from(invitation).where(and(eq(invitation.email, address), open(ctx)));
  return rows.length > 0;
}

export async function readInvitation(ctx: Pick<Ctx, 'db' | 'now'>, token: unknown) {
  if (!isToken(token)) return null;
  const [row] = await ctx.db
    .select({ email: invitation.email, role: invitation.role, invitedBy: invitation.invitedBy })
    .from(invitation)
    .where(and(eq(invitation.tokenHash, await sha256(token)), open(ctx)));
  return row ?? null;
}

/** Uses an invitation, 1 time. `createUser` makes the sign-in account. */
export async function acceptInvitation(
  ctx: Pick<Ctx, 'db' | 'now'>,
  token: string,
  createUser: (email: string) => Promise<{ id: string }>
) {
  const GONE = 'This invitation was used or is too old. Ask for a new link.';
  if (!isToken(token)) throw new Problem(GONE, 'missing');
  const invite = await readInvitation(ctx, token);
  if (!invite) throw new Problem(GONE, 'missing');
  const [existing] = await ctx.db.select({ id: user.id }).from(user).where(eq(user.email, invite.email));
  // Make the account first: it needs the invitation to still be open.
  const account = existing ?? (await createUser(invite.email));
  const [used] = await ctx.db
    .update(invitation)
    .set({ usedAt: ctx.now })
    .where(and(eq(invitation.tokenHash, await sha256(token)), open(ctx)))
    .returning({ id: invitation.id });
  if (!used) throw new Problem(GONE, 'conflict');
  await ctx.db.batch([
    ctx.db.update(user).set({ emailVerified: true }).where(eq(user.id, account.id)),
    ctx.db
      .insert(staffMember)
      .values({ userId: account.id, role: invite.role, createdAt: ctx.now })
      .onConflictDoUpdate({ target: staffMember.userId, set: { role: invite.role, removedAt: null } })
  ]);
  return { email: invite.email, existing: Boolean(existing) };
}
