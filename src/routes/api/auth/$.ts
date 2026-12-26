import { createFileRoute } from '@tanstack/react-router';
import { shelter } from '~/shelter.config';
import { auth } from '~/lib/auth';
import { ipOf, makeCtx } from '~/server/context';
import { limit, Problem } from '~/server/core';

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(request),
      POST: async ({ request }) => {
        // Accounts start at /sign-up (first owner) and /join (invited), never here.
        if (/\/sign-up\b/.test(new URL(request.url).pathname)) return Response.json({ message: 'Staff joins by invitation.' }, { status: 403 });
        if (!new URL(request.url).pathname.endsWith('/sign-out')) {
          try {
            await limit(makeCtx(request), 'sign-in', ipOf(request), shelter.limits.signInsPerHour);
          } catch (error) {
            if (error instanceof Problem) return Response.json({ message: error.message }, { status: 429 });
            throw error;
          }
        }
        return auth.handler(request);
      }
    }
  }
});
