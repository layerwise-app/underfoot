import { createIsomorphicFn } from '@tanstack/react-start';
import { getRequestUrl } from '@tanstack/react-start/server';
import { shelter } from '~/shelter.config';

type Site = {
  name: string;
  description: string;
  /**
   * The address search engines should index, like `https://bloombakery.com`.
   * Empty uses the address each visitor opened. Set it when a custom domain is
   * connected, so the layerwise.site address isn't indexed as a copy.
   */
  url: string;
  /** Share image for link previews: a 1200×630 JPG in `public/`. */
  image: string;
  imageAlt: string;
  /** The `content` of Google Search Console's HTML tag, if it's used. */
  googleSiteVerification: string;
};

/** What search engines and link previews read about this site. */
export const site: Site = {
  name: shelter.name,
  description: shelter.description,
  url: '',
  image: '/og-image.jpg',
  imageAlt: '2 big dogs, 2 cats, and a rabbit stand in a row at their real size in front of a sky-blue wall.',
  googleSiteVerification: ''
};

/** Public pages in `/sitemap.xml`. The page of each animal is added there. */
export const sitemapPaths: string[] = [
  '/',
  '/animals',
  '/adopt',
  ...(shelter.parts.foster ? ['/foster'] : []),
  ...(shelter.parts.volunteer ? ['/volunteer'] : []),
  ...(shelter.parts.wentHome ? ['/went-home'] : []),
  '/visit',
  '/contact'
];

const requestOrigin = createIsomorphicFn()
  .server(() => getRequestUrl().origin)
  .client(() => window.location.origin);

/** Absolute URL for a path or a `public/` file on this site. */
export function siteUrl(path = '/'): string {
  return new URL(path, site.url || requestOrigin()).toString();
}
