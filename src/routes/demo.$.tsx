import { createFileRoute, notFound } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { StaffApp } from '~/components/staff/StaffApp';
import type { Backend } from '~/components/staff/kit';
import { shelter } from '~/shelter.config';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/demo/$')({
  beforeLoad: () => {
    if (!shelter.parts.demo) throw notFound();
  },
  head: () =>
    seo({ title: `Try the staff side: ${shelter.name}`, description: 'The staff side with a sample shelter. Everything stays in your browser.', noindex: true }),
  component: Demo
});

/** The sample shelter only loads here, so other pages don't carry it. */
function Demo() {
  const { _splat } = Route.useParams();
  const [backend, setBackend] = useState<Backend | null>(null);
  useEffect(() => {
    void import('~/demo/backend').then(({ callDemo, demoPhoto, resetDemo }) =>
      setBackend({
        base: '/demo',
        call: callDemo,
        addPhoto: (animalId, alt, ready) => demoPhoto({ animalId, alt, kind: ready.kind, width: ready.width, height: ready.height, small: ready.small }),
        leave: () => {
          resetDemo();
          window.location.assign('/demo');
        }
      })
    );
  }, []);
  if (!backend)
    return (
      <main className='wall' style={{ minHeight: '100svh', padding: 'var(--gutter)' }}>
        <h1 className='name' style={{ fontSize: 'clamp(3rem, 9vw, 8rem)', margin: 0 }}>
          Feeding everybody…
        </h1>
        <noscript>
          <p className='lead'>The demo keeps its shelter in your browser, so it needs JavaScript. The public pages don’t.</p>
        </noscript>
      </main>
    );
  return <StaffApp backend={backend} path={_splat ?? ''} role='owner' name='You' />;
}
