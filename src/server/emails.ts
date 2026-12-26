import { shelter } from '../shelter.config';
import { clock, fullDate, slotLabel } from '../domain/dates';
import { ROLE_LABEL } from '../domain/roles';
import { escapeHtml } from '../domain/text';
import type { Role } from '../domain/types';
import type { Ctx, Email } from './core';

type Block = string | { link: string; label: string };

/** Black on white, big type, 1 thing to press. Reads the same as plain text. */
function letter(to: string, subject: string, title: string, blocks: Block[], end?: Block): Email {
  const { wall, ink, paper, poppy } = shelter.colors;
  const { phone, street, city, state, zip } = shelter.contact;
  const sign = `${shelter.name}, ${street}, ${city}, ${state} ${zip}, ${phone}`;
  const html = (block: Block) =>
    typeof block === 'string'
      ? block
          .split(/\n{2,}/)
          .map((p) => `<p style="margin:0 0 16px;font-size:17px;line-height:1.55;color:${ink}">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
          .join('')
      : `<p style="margin:0 0 20px"><a href="${escapeHtml(block.link)}" style="display:inline-block;background:${ink};color:${paper};padding:14px 20px;font-size:17px;font-weight:700;text-decoration:none">${escapeHtml(block.label)}</a></p>`;
  const small = (block: Block) =>
    typeof block === 'string'
      ? escapeHtml(block)
      : `<a href="${escapeHtml(block.link)}" style="color:${ink}">${escapeHtml(block.label)}</a>`;
  return {
    to,
    subject,
    html: `<!doctype html><html lang="en"><body style="margin:0;background:${paper};font-family:Verdana,Arial,sans-serif"><div style="max-width:560px;margin:0 auto"><div style="background:${wall};padding:28px 24px 22px;border-bottom:6px solid ${poppy}"><div style="font-size:15px;font-weight:700;color:${ink}">${escapeHtml(shelter.name)}</div><h1 style="margin:28px 0 0;font-size:30px;line-height:1.15;color:${ink}">${escapeHtml(title)}</h1></div><div style="padding:26px 24px">${blocks.map(html).join('')}<p style="margin:28px 0 0;font-size:14px;line-height:1.5;color:${ink}">${end ? `${small(end)}<br><br>` : ''}${escapeHtml(sign)}</p></div></div></body></html>`,
    text: `${title}\n\n${blocks.map((b) => (typeof b === 'string' ? b : `${b.label}:\n${b.link}`)).join('\n\n')}\n\n${end ? (typeof end === 'string' ? `${end}\n\n` : `${end.label}: ${end.link}\n\n`) : ''}${sign}\n`
  };
}

const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const LINK_NOTE = 'The link is private. Anybody who has it can see your request, so keep it to yourself.';

export const applicationReceived = (
  ctx: Ctx,
  to: string,
  p: { name: string; animal: string; token: string; slot: string | null; changed: boolean }
) =>
  letter(
    to,
    p.changed ? `Your changes for ${p.animal} are in` : `We have your application for ${p.animal}`,
    p.changed ? 'We changed it.' : 'It’s here. We’ll read it.',
    [
      `Hi ${first(p.name)}, ${p.changed ? `your application for ${p.animal} now says what you just sent. The old version is gone.` : `your application for ${p.animal} came in. Renee reads it today and answers within 3 days, either way.`}`,
      p.slot
        ? `Your visit is on ${slotLabel(p.slot)}. It takes about 30 minutes. Bring everybody who will live with ${p.animal}.`
        : 'You haven’t picked a visit time yet. You can do that on your page.',
      { link: `${ctx.origin}/request/${p.token}`, label: 'See or change your request' }
    ],
    LINK_NOTE
  );

export const visitChanged = (
  ctx: Ctx,
  to: string,
  p: { name: string; animal: string; token: string; slot: string | null; moved: boolean }
) =>
  letter(
    to,
    p.slot ? `Your visit with ${p.animal}: ${slotLabel(p.slot)}` : `Your visit with ${p.animal} is off`,
    p.slot ? (p.moved ? 'New visit time.' : 'See you then.') : 'No visit for now.',
    [
      p.slot
        ? `Hi ${first(p.name)}, you’re meeting ${p.animal} on ${slotLabel(p.slot)}.`
        : `Hi ${first(p.name)}, we took your visit with ${p.animal} off the calendar. Your application stays open.`,
      p.slot
        ? `${shelter.contact.street}, ${shelter.contact.city}. Park along the fence. The goat uses the big door.`
        : 'You can pick another time whenever you like.',
      { link: `${ctx.origin}/request/${p.token}`, label: p.slot ? 'Move or cancel the visit' : 'Pick another time' }
    ],
    LINK_NOTE
  );

export const answerLetter = (
  ctx: Ctx,
  to: string,
  p: { animal: string; yes: boolean; answer: string; token: string; path?: 'request' }
) =>
  letter(
    to,
    `About ${p.animal}`,
    p.yes ? 'Yes.' : 'Our answer.',
    [p.answer, { link: `${ctx.origin}/request/${p.token}`, label: 'Open your request' }],
    `We delete your address, phone number, and answers ${shelter.limits.deleteDetailsAfterDays} days after a request is closed.`
  );

export const fosterReceived = (ctx: Ctx, to: string, p: { name: string; token: string; changed: boolean }) =>
  letter(
    to,
    p.changed ? 'Your foster details are changed' : 'Thank you for offering to foster',
    p.changed ? 'We changed it.' : 'You’re on the list.',
    [
      `Hi ${first(p.name)}, we have what we need. When an animal who fits needs a place, Renee calls you. You can always say no, and we’ll still like you.`,
      { link: `${ctx.origin}/request/${p.token}`, label: 'See your request' }
    ],
    LINK_NOTE
  );

type ShiftInfo = { id: string; name: string; what: string; date: string; start: string; end: string };
export const shiftLetter = (
  ctx: Ctx,
  to: string,
  p: { name: string; token: string; shift: ShiftInfo; kind: 'on' | 'swap' | 'off' | 'cancelled' }
) => {
  const when = `${fullDate(p.shift.date)}, ${clock(p.shift.start)} to ${clock(p.shift.end)}`;
  const say = {
    on: [`You’re on: ${p.shift.name}, ${when}`, 'You’re on.', `${p.shift.name}, ${when}. ${p.shift.what}`],
    swap: [`Swapped. You’re on: ${p.shift.name}, ${when}`, 'Swapped.', `You’re now on ${p.shift.name}, ${when}. ${p.shift.what}`],
    off: [`You’re off: ${p.shift.name}, ${when}`, 'You’re off.', `We took you off ${p.shift.name}, ${when}. Thanks for telling us early.`],
    cancelled: [`Cancelled by us: ${p.shift.name}, ${when}`, 'We cancelled this shift.', `${p.shift.name}, ${when}, isn’t happening. Sorry about that. Please pick another if you can.`]
  }[p.kind] as [string, string, string];
  return letter(
    to,
    say[0],
    say[1],
    [
      `Hi ${first(p.name)}.`,
      say[2],
      { link: `${ctx.origin}/shifts/${p.token}`, label: 'Swap, cancel, or add to your calendar' }
    ],
    { link: `${ctx.origin}/shifts/${p.token}/stop`, label: 'Stop emails about shifts' }
  );
};

export const staffInvitation = (ctx: Ctx, to: string, p: { by: string; role: Role; token: string }) =>
  letter(
    to,
    `${p.by} invited you to the staff side of ${shelter.name}`,
    'Come on in.',
    [
      `${p.by} set you up as ${ROLE_LABEL[p.role].toLowerCase()} at ${shelter.name}. Pick a password and you’re done.`,
      { link: `${ctx.origin}/join/${p.token}`, label: 'Set your password' }
    ],
    `The link works 1 time, within ${shelter.limits.inviteDays} days. If you don’t know ${p.by}, ignore this email.`
  );
