import { createFileRoute } from '@tanstack/react-router';
import { makeCtx } from '~/server/context';
import { floorStatus } from '~/server/public';

/** A page that is already open asks here who went home. */
export const Route = createFileRoute('/api/floor')({
  server: {
    handlers: {
      GET: async ({ request }) => Response.json(await floorStatus(makeCtx(request)), { headers: { 'Cache-Control': 'no-store' } })
    }
  }
});
