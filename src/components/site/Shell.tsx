import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { shelter } from '~/shelter.config';
import type { OpenLabel } from '~/domain/dates';
import { donationLink } from '~/domain/text';

const { parts, contact } = shelter;

export function TopLine({ open }: { open?: string | OpenLabel }) {
  return (
    <header className='top'>
      <Link to='/' className='top-home'>
        <img src='/logo.svg' alt='' width={36} height={36} />
        {shelter.name}
      </Link>
      {typeof open === 'object' ? (
        <span className='top-open'>
          <span className='is-long'>{open.long}</span>
          <span className='is-short'>{open.short}</span>
        </span>
      ) : (
        <span className={open ? 'top-open' : 'top-open top-tag'}>{open ?? shelter.tagline}</span>
      )}
    </header>
  );
}

function MoreLinks({ className }: { className?: string }) {
  return (
    <>
      {parts.foster && <Link to='/foster' className={className}>Foster</Link>}
      {parts.volunteer && <Link to='/volunteer' className={className}>Volunteer</Link>}
      {parts.wentHome && <Link to='/went-home' className={className}>Went home</Link>}
      <Link to='/contact' className={className}>Contact</Link>
    </>
  );
}

/** The floor: main navigation, on the bottom edge of every public page. */
export function Bar({ act }: { act?: ReactNode }) {
  return (
    <nav className='bar' aria-label='Main'>
      <Link to='/animals'>Animals</Link>
      <Link to='/adopt' activeOptions={{ exact: true }}>
        Adopting
      </Link>
      <MoreLinks className='is-more' />
      <details className='bar-more' name='more'>
        <summary>More</summary>
        <div className='bar-sheet' onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}>
          <Link to='/'>Home</Link>
          <MoreLinks />
          <Link to='/visit'>Hours and the way here</Link>
        </div>
      </details>
      {act ?? (
        <Link to='/visit' className='bar-act'>
          Visit us
        </Link>
      )}
    </nav>
  );
}

export function Badge({ dark = false }: { dark?: boolean }) {
  return (
    <a className='foot-badge' href='https://layerwise.app' target='_blank' rel='noopener'>
      <img
        src={dark ? 'https://layerwise.app/powered-by-dark.png' : 'https://layerwise.app/powered-by.png'}
        alt='Powered by Layerwise'
        width={174}
        height={28}
        loading='lazy'
      />
    </a>
  );
}

export function Footer() {
  const give = parts.donations ? donationLink(shelter.donationUrl) : null;
  return (
    <footer className='foot'>
      <div>
        <p className='name' style={{ fontSize: '2rem', marginBottom: 12 }}>
          {shelter.name}
        </p>
        <p>
          {contact.street}, {contact.city}, {contact.state} {contact.zip}
        </p>
        <p>
          <a className='link' href={`tel:${contact.phone.replace(/\D/g, '')}`}>
            {contact.phone}
          </a>
          {', '}
          <a className='link' href={`mailto:${contact.email}`}>
            {contact.email}
          </a>
        </p>
      </div>
      <p className='foot-links'>
        {give && (
          <a className='link' href={give} rel='noopener'>
            Give money
          </a>
        )}
        <Link className='link' to='/visit'>
          Things we need today
        </Link>
        <Link className='link' to='/dashboard/$' params={{ _splat: '' }}>
          Staff
        </Link>
        {parts.demo && (
          <Link className='link' to='/demo/$' params={{ _splat: '' }}>
            Try the staff side
          </Link>
        )}
      </p>
      <Badge />
    </footer>
  );
}

export function Page({ children, act, open, wall = false, top = true }: { children: ReactNode; act?: ReactNode; open?: string | OpenLabel; wall?: boolean; top?: boolean }) {
  return (
    <>
      <a className='skip' href='#main'>
        Skip to the page
      </a>
      <Bar act={act} />
      <div className='page'>
        {top && (
          <div className={wall ? 'wall' : undefined}>
            <TopLine open={open} />
          </div>
        )}
        <main id='main' tabIndex={-1} style={{ outline: 'none' }}>
          {children}
        </main>
        <Footer />
      </div>
    </>
  );
}
