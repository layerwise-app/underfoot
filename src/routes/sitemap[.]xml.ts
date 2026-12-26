import { createFileRoute } from '@tanstack/react-router';
import { sitemapPaths, siteUrl } from '~/lib/site';
import { makeCtx } from '~/server/context';
import { sitemapSlugs } from '~/server/public';

// Lists `sitemapPaths` and 1 page for each animal, also those who went home.
export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const slugs = await sitemapSlugs(makeCtx(request));
        const urls = [...sitemapPaths, ...slugs.map((slug) => `/animals/${slug}`)]
          .map((path) => `  <url><loc>${escapeXml(siteUrl(path))}</loc></url>`)
          .join('\n');
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
          { headers: { 'content-type': 'application/xml; charset=utf-8' } }
        );
      }
    }
  }
});

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
