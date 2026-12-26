import { createFileRoute, Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { shelter } from '~/shelter.config';
import { clock, dayOf, plural, shortDate } from '~/domain/dates';
import { rank, type Answers } from '~/domain/match';
import { donationLink } from '~/domain/text';
import { Floor } from '~/components/site/Floor';
import { Front } from '~/components/site/Front';
import { useFloor } from '~/components/site/going-home';
import { photoSet } from '~/components/site/pics';
import { Questions } from '~/components/site/Questions';
import { Shelf } from '~/components/site/Shelf';
import { Page } from '~/components/site/Shell';
import { getHome } from '~/lib/api/public.functions';
import type { FloorAnimal } from '~/server/public';
import { shelterLd } from '~/lib/shelter-ld';
import { site } from '~/lib/site';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/')({
  loader: () => getHome(),
  head: () =>
    seo({
      title: `${shelter.name}: ${shelter.tagline}`,
      description: site.description,
      path: '/',
      jsonLd: shelterLd()
    }),
  component: Home
});

function Home() {
  const { animals: first, needs, home, open, today, shifts } = Route.useLoaderData();
  const { animals } = useFloor(first);
  const here = animals.filter((animal) => animal.status !== 'adopted');
  const total = here.reduce((sum, animal) => sum + animal.count, 0);
  const { parts } = shelter;
  return (
    <Page top={false}>
      <Floor animals={animals} today={today} open={open} total={total} />
      <WhoFor animals={here} today={today} />
      <section className='wall band wrap'>
        <div className='split is-wide-left'>
          <div>
            <h2 className='big'>What we need today</h2>
            <ul className='rows'>
              {needs.map((need) => (
                <li key={need.id}>
                  <span>{need.label}</span>
                  <b>{need.amount}</b>
                </li>
              ))}
            </ul>
            {needs.length === 0 && <p className='lead'>Nothing. That has happened 2 times since 2020.</p>}
            <p style={{ marginTop: 26 }}>
              Bring it to the front door{parts.donations && donationLink(shelter.donationUrl) ? <>, or <a className='link' href={donationLink(shelter.donationUrl)!} rel='noopener'>give money on our donation page</a></> : ''}. Both turn into the same thing.
            </p>
          </div>
          {parts.volunteer && (
            <div>
              <h3 className='mid'>Shifts with room this week</h3>
              <ul className='rows'>
                {shifts.slice(0, 5).map((shift) => (
                  <li key={shift.id}>
                    <Link className='link' to='/volunteer' search={{ shift: shift.id }} hash='sign-up'>
                      {shift.name}
                    </Link>
                    <span>
                      {shortDate(shift.date)}, {clock(shift.start)}
                    </span>
                  </li>
                ))}
              </ul>
              <p>
                <Link className='link' to='/volunteer'>
                  {shifts.length > 0 ? `See all ${shifts.length} shifts` : 'This week is full. See the next one'}
                </Link>
              </p>
            </div>
          )}
        </div>
      </section>
      {parts.wentHome && home.length > 0 && (
        <section className='band wrap'>
          <h2 className='big'>They don’t live here anymore</h2>
          <ul className='homes'>
            {home.slice(0, 3).map((animal, i) => (
              <li key={animal.id} style={{ gridColumn: ['1 / 6', '6 / 10', '10 / 13'][i] }}>
                <Link to='/animals/$slug' params={{ slug: animal.slug }}>
                  {animal.photos[0] && <img {...photoSet(animal.photos[0], '(max-width: 640px) 92vw, 40vw')} loading='lazy' style={{ aspectRatio: ['5 / 4', '1', '4 / 5'][i] }} />}
                  <div><h3 className='name'>{animal.name}</h3>
                  <p>{animal.wentTo}</p>
                  <p className='quiet'>{animal.adoptedAt ? dayOf(animal.adoptedAt) : ''}</p></div>
                </Link>
              </li>
            ))}
          </ul>
          <p style={{ marginTop: 34 }}>
            <Link className='link' to='/went-home'>
              Everybody who went home
            </Link>
          </p>
        </section>
      )}
    </Page>
  );
}

function WhoFor({ animals, today }: { animals: FloorAnimal[]; today: string }) {
  const [answers, setAnswers] = useState<Answers>({});
  const questions = useRef<HTMLFormElement>(null);
  const asked = Object.keys(answers).length;
  const total = animals.reduce((sum, animal) => sum + animal.count, 0);
  const ranked = rank(animals, answers);
  const fits = ranked.filter((item) => item.match.verdict === 'fits').length;
  return (
    <section className='band wrap' aria-labelledby='who-title'>
      <h2 className='big' id='who-title'>
        Who is it for?
      </h2>
      <p className='lead' style={{ maxWidth: '34em', margin: '0 0 30px' }}>
        5 questions about your home, 1 tap each. The animals who fit move to the front and say why. Nobody disappears. These are plain rules written by the people who clean the kennels. No AI.
      </p>
      <form action='/animals' method='get' ref={questions}>
        <Questions answers={answers} onAnswer={(key, value) => setAnswers((old) => ({ ...old, [key]: value }))} />
        <button className='btn no-js' style={{ marginTop: 24 }}>
          Show me who fits
        </button>
      </form>
      <Front near={questions} ranked={ranked} asked={asked}>
        <Link to='/animals' search={answers} hash='list' className='link'>
          See all {total}{asked > 0 ? ' in this order' : ''}
        </Link>
      </Front>
      {asked > 0 && (
        <div style={{ marginTop: 44 }}>
          <p className='lead'>
            <strong>{fits > 0 ? `${plural(fits, 'animal fits', 'animals fit')} so far.` : 'Nobody fits without a talk. That’s fine, we like talking.'}</strong>{' '}
            {asked < 5 ? `${plural(5 - asked, 'question')} to go.` : 'That was all 5.'}
          </p>
          <ul className='shelves is-front'>
            {ranked.slice(0, 5).map(({ animal, match }) => (
              <Shelf key={animal.id} animal={animal} today={today} match={match} />
            ))}
          </ul>
          <p>
            <Link to='/animals' search={answers} hash='list' className='btn'>
              See all {total} in this order
            </Link>
          </p>
        </div>
      )}
    </section>
  );
}
