import { createFileRoute } from '@tanstack/react-router';
import { shelter } from '~/shelter.config';
import { escapeHtml } from '~/domain/text';
import { fromHere, ipOf, makeCtx } from '~/server/context';
import { Problem } from '~/server/core';
import { sendApplication, sendFoster, setVisit, withdraw } from '~/server/requests';
import { joinShift, leaveShift, setEmails, swapShift } from '~/server/shifts';
import { toResult } from '~/server/staff';

/** Every public form posts here, as a plain form or from the page's script.
 * Both get the same checks and the same answers. */
async function handle(request: Request, what: string): Promise<string> {
  if (!fromHere(request)) throw new Problem('That form didn’t come from this site.', 'denied');
  if (Number(request.headers.get('content-length') ?? 0) > 60_000) throw new Problem('That’s too long for this form.', 'limit');
  const form = Object.fromEntries(
    [...(await request.formData())].filter((entry): entry is [string, string] => typeof entry[1] === 'string')
  );
  const ctx = makeCtx(request);
  const ip = ipOf(request);
  const token = form.token ?? '';
  const mail = (sent: boolean) => (sent ? '' : '&mail=off');
  switch (what) {
    case 'adopt': {
      const sent = await sendApplication(ctx, { slug: form.slug ?? '', form, ip });
      const visit = sent.visit === 'taken' ? '&visit=taken' : '';
      return sent.token
        ? `/request/${sent.token}?news=${sent.kind}${visit}${mail(sent.emailed)}`
        : `/thanks?for=adopt&news=${sent.kind}${visit}${mail(sent.emailed)}`;
    }
    case 'foster': {
      const sent = await sendFoster(ctx, { form, ip });
      return sent.token
        ? `/request/${sent.token}?news=${sent.kind}${mail(sent.emailed)}`
        : `/thanks?for=foster&news=${sent.kind}${mail(sent.emailed)}`;
    }
    case 'visit': {
      const result = await setVisit(ctx, { token, slot: form.slot ?? '', ip });
      return `/request/${token}?news=${result.slot ? 'visit' : 'novisit'}${mail(result.emailed)}`;
    }
    case 'withdraw':
      await withdraw(ctx, { token, ip });
      return `/request/${token}?news=withdrawn`;
    case 'join': {
      const result = await joinShift(ctx, { shiftId: form.shift ?? '', form, ip });
      return result.token
        ? `/shifts/${result.token}?news=on${mail(result.emailed)}`
        : `/thanks?for=shift&news=${result.kind}${mail(result.emailed)}`;
    }
    case 'leave': {
      const result = await leaveShift(ctx, { token, shiftId: form.shift ?? '', ip });
      return `/shifts/${token}?news=off${mail(result.emailed)}`;
    }
    case 'swap': {
      const result = await swapShift(ctx, { token, from: form.shift ?? '', to: form.to ?? '', ip });
      return `/shifts/${token}?news=swapped${mail(result.emailed)}`;
    }
    case 'emails':
      await setEmails(ctx, { token, on: form.on === '1', ip });
      return `/shifts/${token}?news=${form.on === '1' ? 'emails-on' : 'emails-off'}`;
    default:
      throw new Problem('We don’t have that form.', 'missing');
  }
}

const STATUS = { conflict: 409, missing: 404, denied: 403, invalid: 422, limit: 429, error: 500 } as const;

/** Shown without JavaScript when something is missing. */
function sorry(message: string, fields: Record<string, string>): string {
  const { wall, ink, paper, poppy } = shelter.colors;
  const list = Object.entries(fields)
    .map(([name, problem]) => `<li><b>${escapeHtml(name)}</b>: ${escapeHtml(problem)}</li>`)
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Not sent yet: ${escapeHtml(shelter.name)}</title></head><body style="margin:0;background:${wall};color:${ink};font:18px/1.5 Verdana,sans-serif"><main style="max-width:36rem;margin:0 auto;padding:12vh 24px 40px"><h1 style="font-size:40px;line-height:1.1;margin:0 0 20px">Not sent yet.</h1><p>${escapeHtml(message)}</p>${list ? `<ul>${list}</ul>` : ''}<p>Use your browser’s Back button. Your answers are still there.</p><p style="border-top:6px solid ${poppy};background:${paper};padding:16px">Stuck? Call ${escapeHtml(shelter.contact.phone)}.</p></main></body></html>`;
}

export const Route = createFileRoute('/send/$what')({
  server: {
    handlers: {
      GET: () => new Response(null, { status: 303, headers: { Location: '/' } }),
      POST: async ({ request, params }) => {
        const json = request.headers.get('accept')?.includes('application/json');
        const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
        try {
          const to = await handle(request, params.what);
          return json
            ? Response.json({ ok: true, to }, { headers })
            : new Response(null, { status: 303, headers: { ...headers, Location: to } });
        } catch (error) {
          const { code, message, fields } = toResult(error);
          return json
            ? Response.json({ ok: false, code, message, fields }, { status: STATUS[code], headers })
            : new Response(sorry(message, fields), {
                status: STATUS[code],
                headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' }
              });
        }
      }
    }
  }
});
