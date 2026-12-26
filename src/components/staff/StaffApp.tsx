import { useCallback, useMemo, useState } from 'react';
import { can, ROLE_LABEL, type Capability } from '~/domain/roles';
import type { Role } from '~/domain/types';
import { shelter } from '~/shelter.config';
import { AnimalEdit } from './AnimalEdit';
import { AnimalPage } from './AnimalPage';
import { AnimalNew } from './AnimalNew';
import { AnimalList } from './AnimalList';
import { KennelCard } from './KennelCard';
import { StaffContext, Title, To, type Backend } from './kit';
import { Needs, People } from './Office';
import { FosterOffers, RequestList, SideBySide } from './Requests';
import { Shifts } from './Shifts';
import { Today } from './Today';

const TABS: Array<{ to: string; label: string; needs: Capability }> = [
  { to: '', label: 'Today', needs: 'any' },
  { to: 'animals', label: 'Animals', needs: 'animals' },
  { to: 'requests', label: 'Requests', needs: 'requests' },
  { to: 'shifts', label: 'Shifts', needs: 'shifts' }
];

export function StaffApp({ backend, path, role, name }: { backend: Backend; path: string; role: Role; name: string }) {
  const [said, setSaid] = useState<{ text: string; bad: boolean; at: number } | null>(null);
  const say = useCallback((text: string, bad = false) => setSaid({ text, bad, at: Date.now() }), []);
  const staff = useMemo(() => ({ ...backend, role, name, say }), [backend, role, name, say]);
  const [area = '', id, what] = path.replace(/\/+$/, '').split('/');
  const demo = backend.base === '/demo';

  if (area === 'animals' && id && what === 'card')
    return (
      <StaffContext value={staff}>
        <KennelCard id={id} />
      </StaffContext>
    );
  const screen = () => {
    const allowed = { animals: 'animals', needs: 'animals', requests: 'requests', foster: 'requests', shifts: 'shifts', people: 'people' }[area] as Capability | undefined;
    if (allowed && !can(role, allowed)) return <Nothing title='Not your keys' text={`A ${ROLE_LABEL[role].toLowerCase()} can’t open this. An owner can change that.`} />;
    if (area === '') return <Today />;
    if (area === 'animals' && !id) return <AnimalList />;
    if (area === 'animals' && id === 'new') return <AnimalNew />;
    if (area === 'animals' && what === 'edit') return <AnimalEdit id={id!} />;
    if (area === 'animals') return <AnimalPage id={id!} />;
    if (area === 'requests') return id ? <SideBySide animalId={id} /> : <RequestList />;
    if (area === 'foster') return <FosterOffers />;
    if (area === 'shifts') return <Shifts />;
    if (area === 'needs') return <Needs />;
    if (area === 'people') return <People />;
    return <Nothing title='Nothing here' text='That page doesn’t exist.' />;
  };
  return (
    <StaffContext value={staff}>
      <a className='skip' href='#main'>
        Skip to the page
      </a>
      <nav className='bar s-bar' aria-label='Staff'>
        {TABS.filter((tab) => can(role, tab.needs)).map((tab) => (
          <Tab key={tab.to} to={tab.to} on={tab.to === area || (tab.to === 'requests' && area === 'foster')}>
            {tab.label}
          </Tab>
        ))}
        <details className='bar-more s-more'>
          <summary>More</summary>
          <div className='bar-sheet' onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}>
            {can(role, 'animals') && <To to='needs'>Things we need</To>}
            {can(role, 'people') && <To to='people'>People</To>}
            <a href='/'>The public site</a>
            <button type='button' onClick={backend.leave}>
              {demo ? 'Start the demo over' : `Sign out, ${name.split(' ')[0]}`}
            </button>
            <a className='s-by' href='https://layerwise.app' target='_blank' rel='noopener'>
              Powered by Layerwise
            </a>
          </div>
        </details>
      </nav>
      <div className='staff page'>
        {demo && (
          <p className='s-demo'>
            <strong>This is a demo.</strong> Everything you change stays in this browser. No email goes out.
          </p>
        )}
        <main id='main' tabIndex={-1} key={path}>
          {screen()}
        </main>
      </div>
      <div className={`s-said${said?.bad ? ' is-bad' : ''}`} role={said?.bad ? 'alert' : 'status'} data-on={said ? '' : undefined}>
        {said && (
          <>
            <span key={said.at}>{said.text}</span>
            <button type='button' onClick={() => setSaid(null)}>
              OK
            </button>
          </>
        )}
      </div>
    </StaffContext>
  );
}

function Tab({ to, on, children }: { to: string; on: boolean; children: string }) {
  return (
    <span className='s-tab' data-on={on || undefined}>
      <To to={to}>{children}</To>
    </span>
  );
}

const Nothing = ({ title, text }: { title: string; text: string }) => (
  <>
    <Title>{title}</Title>
    <p className='lead'>
      {text} Or call <span className='tel'>{shelter.contact.phone}</span>.
    </p>
    <p>
      <To to='' className='btn'>
        Back to today
      </To>
    </p>
  </>
);
