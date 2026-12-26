/// <reference types="vite/client" />
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import type { CSSProperties, ReactNode } from 'react';
import { DefaultCatchBoundary } from '~/components/DefaultCatchBoundary';
import { NotFound } from '~/components/NotFound';
import { site } from '~/lib/site';
import { shelter } from '~/shelter.config';
import { seo } from '~/utils/seo';
import '~/styles/app.css';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // Site-wide defaults; each page's `seo()` overrides tags with the same name.
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'theme-color', content: shelter.colors.wall },
      ...(site.googleSiteVerification ? [{ name: 'google-site-verification', content: site.googleSiteVerification }] : []),
      ...seo({ title: site.name, description: site.description }).meta
    ],
    links: [
      { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
      { rel: 'icon', href: '/logo.svg', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/site.webmanifest' }
    ],
    // Pages hide a few things only when a script can bring them back.
    scripts: [{ children: "document.documentElement.classList.add('js')" }]
  }),
  errorComponent: (props) => (
    <RootDocument>
      <DefaultCatchBoundary {...props} />
    </RootDocument>
  ),
  notFoundComponent: () => <NotFound />,
  component: () => (
    <RootDocument>
      <Outlet />
    </RootDocument>
  )
});

const { colors, fonts } = shelter;
/** Colors and fonts from the config file, over the defaults in the CSS. */
const paint = {
  '--wall': colors.wall,
  '--wall-deep': colors.wallDeep,
  '--paper': colors.paper,
  '--ink': colors.ink,
  '--soft': colors.soft,
  '--poppy': colors.poppy,
  '--poppy-deep': colors.poppyDeep,
  '--names': fonts.names,
  '--text': fonts.text
} as CSSProperties;

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang='en' style={paint} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
