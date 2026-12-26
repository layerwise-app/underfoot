import { env } from 'cloudflare:workers';
import { createFileRoute } from '@tanstack/react-router';
import { makeCtx } from '~/server/context';
import { storedPhoto } from '~/server/public';

/** Photos that staff added. They sit in private Storage, and only files that
 * belong to an animal's page come out here. */
export const Route = createFileRoute('/photo/$file')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const match = /^([0-9a-f-]{36})(-480|-960|-1600|-s)?\.(webp|jpg)$/.exec(params.file);
        if (!match || !(await storedPhoto(makeCtx(request), match[1]!))) return new Response('Not found', { status: 404 });
        const object = await env.STORAGE.get(`animals/${params.file}`);
        if (!object) return new Response('Not found', { status: 404 });
        return new Response(object.body, {
          headers: {
            'Content-Type': object.contentType,
            'Content-Security-Policy': "default-src 'none'",
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'public, max-age=31536000, immutable'
          }
        });
      }
    }
  }
});
