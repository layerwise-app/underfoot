import { Link, rootRouteId, useMatch, useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { shelter } from '~/shelter.config';

/** Something broke. What exactly stays in the server's log, not on the page. */
export function DefaultCatchBoundary(_props: ErrorComponentProps) {
  const router = useRouter();
  const isRoot = useMatch({ strict: false, select: (state) => state.id === rootRouteId });
  return (
    <main className='wall' style={{ minHeight: '100svh', display: 'grid', alignContent: 'end' }}>
      <div className='wrap' style={{ paddingBottom: 60 }}>
        <h1 className='name' style={{ fontSize: 'clamp(3.4rem, 13vw, 11rem)', margin: '0 0 0.24em' }}>
          Knocked over.
        </h1>
        <p className='lead' style={{ maxWidth: '30em' }}>
          This page broke on our side. Nothing you sent is lost. Try again, or call <span className='tel'>{shelter.contact.phone}</span>.
        </p>
        <p style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: 0 }}>
          <button type='button' className='btn' onClick={() => void router.invalidate()}>
            Try again
          </button>
          {!isRoot && (
            <Link to='/' className='btn btn-line'>
              Go to the front door
            </Link>
          )}
        </p>
      </div>
      <div style={{ height: 24, background: 'var(--paper)', borderTop: '3px solid var(--ink)' }} />
    </main>
  );
}
