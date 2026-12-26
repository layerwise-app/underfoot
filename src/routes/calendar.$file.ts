import { createFileRoute } from '@tanstack/react-router';
import { shiftCalendar } from '~/domain/ics';
import { makeCtx } from '~/server/context';
import { shiftForCalendar } from '~/server/shifts';

/** A calendar file for 1 shift. It says when and where, never who. */
export const Route = createFileRoute('/calendar/$file')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const id = params.file.replace(/\.ics$/, '');
        const ctx = makeCtx(request);
        const shift = /^[\w-]{1,60}$/.test(id) ? await shiftForCalendar(ctx, id) : null;
        if (!shift) return new Response('We don’t have that shift.', { status: 404 });
        return new Response(shiftCalendar(shift, ctx.now), {
          headers: {
            'Content-Type': 'text/calendar; charset=utf-8',
            'Content-Disposition': `attachment; filename="shift-${shift.id}.ics"`
          }
        });
      }
    }
  }
});
