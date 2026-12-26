import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { shelter } from '~/shelter.config';
import { clock, dayName, fullDate, longDate, plural } from '~/domain/dates';
import { readForm, VOLUNTEER_FIELDS } from '~/domain/forms';
import { Question, SendForm } from '~/components/site/Form';
import { keep, tokenIn } from '~/components/site/keep';
import { Places } from '~/components/site/Places';
import { Page } from '~/components/site/Shell';
import { getShifts } from '~/lib/api/public.functions';
import { seo } from '~/utils/seo';

type Search = { week?: number; shift?: string };
export const Route = createFileRoute('/volunteer')({
  beforeLoad: () => {
    if (!shelter.parts.volunteer) throw notFound();
  },
  validateSearch: (raw: Record<string, unknown>): Search => ({
    ...(Number(raw.week) > 0 ? { week: Math.min(shelter.limits.shiftWeeksAhead - 1, Math.floor(Number(raw.week))) } : {}),
    ...(typeof raw.shift === 'string' && /^\d{4}-\d{2}-\d{2}-[\w-]{1,30}$/.test(raw.shift) ? { shift: raw.shift } : {})
  }),
  loaderDeps: ({ search }) => ({ week: search.week, shift: search.shift }),
  loader: ({ deps }) => getShifts({ data: { week: deps.week ?? 0, shift: deps.shift } }),
  head: () =>
    seo({
      title: `Volunteer shifts this week: ${shelter.name}, Tulsa`,
      description: 'Pick a shift with a free place, 2 to 2.5 hours. Clean, walk, or sit still in the cat room. No account needed.',
      path: '/volunteer'
    }),
  component: Volunteer
});

function Volunteer() {
  const { shifts, week, from, picked } = Route.useLoaderData();
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => setToken(keep.read<string>('volunteer')), []);
  const days = [...new Set(shifts.map((shift) => shift.date))];
  const free = shifts.reduce((sum, shift) => sum + Math.max(0, shift.places - shift.taken), 0);
  return (
    <Page wall>
      <section className='wall wrap' style={{ paddingTop: 'clamp(16px, 4vw, 56px)', paddingBottom: 'clamp(36px, 5vw, 70px)' }}>
        <h1 className='name' style={{ fontSize: 'clamp(3.2rem, 11.4vw, 11rem)', margin: '0 0 0.24em' }}>
          Got 2 hours?
        </h1>
        <p className='lead' style={{ maxWidth: '34em', margin: 0 }}>
          Pick a shift and show up. No training weekend, no essay. Somebody will hand you a hose or a rabbit and explain. You can swap or cancel with your own link, without a phone call.
          {token && (
            <>
              {' '}
              <Link className='link' to='/shifts/$token' params={{ token }}>
                See your own shifts
              </Link>
              .
            </>
          )}
        </p>
      </section>
      {picked && (
        <section className='band wrap' id='sign-up' style={{ borderTop: '3px solid var(--ink)' }}>
          <h2 className='big'>{picked.name}</h2>
          <p className='lead' style={{ marginTop: 0 }}>
            <strong>
              {fullDate(picked.date)}, {clock(picked.start)} to {clock(picked.end)}.
            </strong>{' '}
            {picked.what}
          </p>
          {picked.cancelled || picked.taken >= picked.places ? (
            <p className='lead'>{picked.cancelled ? 'We cancelled this shift.' : 'This shift is full.'} The list below has others.</p>
          ) : (
            <SendForm
              what='join'
              check={token ? undefined : (form) => readForm(VOLUNTEER_FIELDS, Object.fromEntries(form)).problems}
              onSent={(to) => tokenIn(to) && keep.write('volunteer', tokenIn(to))}
            >
              {({ busy, problems }) => (
                <>
                  <input type='hidden' name='shift' value={picked.id} />
                  {token ? (
                    <>
                      <input type='hidden' name='token' value={token} />
                      <p>We know you from last time, so there’s nothing to fill in.</p>
                    </>
                  ) : (
                    VOLUNTEER_FIELDS.map((field) => <Question key={field.name} field={field} problem={problems[field.name]} />)
                  )}
                  <p style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: 0 }}>
                    <button className='btn btn-poppy' disabled={busy}>
                      {busy ? 'Signing you up…' : 'Take this shift'}
                    </button>
                    {token && (
                      <button
                        type='button'
                        className='btn btn-line'
                        onClick={() => {
                          keep.drop('volunteer');
                          setToken(null);
                        }}
                      >
                        I’m somebody else
                      </button>
                    )}
                  </p>
                </>
              )}
            </SendForm>
          )}
        </section>
      )}
      <section className='band wrap'>
        <h2 className='big' id='week'>
          {week === 0 ? 'The next 7 days' : `From ${longDate(from)}`}
        </h2>
        <nav className='filters' aria-label='Week' style={{ marginBottom: 26 }}>
          {Array.from({ length: shelter.limits.shiftWeeksAhead }, (_, i) => (
            <Link key={i} to='/volunteer' search={i ? { week: i } : {}} data-on={i === week || undefined} activeOptions={{ exact: true }} resetScroll={false}>
              {i === 0 ? 'This week' : `In ${plural(i, 'week')}`}
              {i === week && <span className='sr'>, chosen</span>}
            </Link>
          ))}
        </nav>
        <p className='lead'>
          <strong>{free > 0 ? `${plural(free, 'free place', 'free places')}.` : 'All full. That’s a first.'}</strong> A black bar is a person, an empty bar is waiting for you.
        </p>
        <div className='week'>
          {days.map((date) => (
            <div className='week-day' key={date}>
              <h3 className='mid name'>
                {dayName(date)}
                <span className='week-date'>{longDate(date)}</span>
              </h3>
              <div>
                {shifts
                  .filter((shift) => shift.date === date)
                  .map((shift) => (
                    <div className='shift' key={shift.id}>
                      <strong>
                        {clock(shift.start)} to {clock(shift.end)}
                      </strong>
                      <p className='shift-what'>
                        <b>{shift.name}.</b> {shift.what}
                        <br />
                        <Places taken={shift.taken} places={shift.places} />{' '}
                        <a className='link' href={`/calendar/${shift.id}.ics`} download>
                          Calendar file
                        </a>
                      </p>
                      {shift.over ? (
                        <span>Started already</span>
                      ) : shift.taken < shift.places ? (
                        <Link className='btn btn-line' to='/volunteer' search={{ ...(week ? { week } : {}), shift: shift.id }} hash='sign-up' aria-label={`Sign up for ${shift.name}, ${longDate(date)}`}>
                          Sign up
                        </Link>
                      ) : (
                        <span>Full</span>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </section>
      <div className='photo-wide'>
        <img
          src='/scene/volunteer-1280.webp'
          srcSet='/scene/volunteer-640.webp 640w, /scene/volunteer-1280.webp 1280w, /scene/volunteer-1920.webp 1920w'
          sizes='100vw'
          alt='A volunteer in a dark hooded jacket crouches under bare trees and holds a tennis ball out to a brown dog on a leash.'
          loading='lazy'
          style={{ height: 'clamp(260px, 50vw, 680px)', objectFit: 'cover' }}
        />
      </div>
      <section className='band wrap split'>
        <div>
          <h2 className='mid name'>Wear</h2>
          <p className='lead' style={{ margin: 0 }}>Closed shoes. Pants that can lose a fight with a puppy. Nothing with strings if you’re near the goat.</p>
        </div>
        <div>
          <h2 className='mid name'>Good to know</h2>
          <p className='lead' style={{ margin: 0 }}>From 16 on your own, from 10 with a parent. We have gloves, aprons, and coffee that Walt makes too strong. If you’re late, just come.</p>
        </div>
      </section>
    </Page>
  );
}
