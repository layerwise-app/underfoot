import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { shelter } from '~/shelter.config';
import { dayOf } from '~/domain/dates';
import { photoSet } from '~/components/site/pics';
import { Page } from '~/components/site/Shell';
import { getWentHome } from '~/lib/api/public.functions';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/went-home')({
  beforeLoad: () => {
    if (!shelter.parts.wentHome) throw notFound();
  },
  loader: () => getWentHome(),
  head: () =>
    seo({
      title: `They went home: ${shelter.name}`,
      description: 'The animals who don’t live here anymore, with 1 line about where each of them went.',
      path: '/went-home'
    }),
  component: WentHome
});

/** Wide, narrow, wide: photos hang the way people hang photos. */
const HANG = [
  { at: '1 / 8', ratio: '3 / 2' },
  { at: '9 / 13', ratio: '4 / 5' },
  { at: '1 / 5', ratio: '4 / 5' },
  { at: '6 / 13', ratio: '3 / 2' },
  { at: '2 / 7', ratio: '1' },
  { at: '7 / 12', ratio: '5 / 4' }
];

function WentHome() {
  const { animals } = Route.useLoaderData();
  return (
    <Page wall>
      <section className='wall wrap' style={{ paddingTop: 'clamp(16px, 4vw, 56px)', paddingBottom: 'clamp(36px, 5vw, 70px)' }}>
        <h1 className='name' style={{ fontSize: 'clamp(3.2rem, 11.4vw, 11rem)', margin: '0 0 0.24em' }}>
          Gone. Good.
        </h1>
        <p className='lead' style={{ maxWidth: '32em', margin: 0 }}>
          The whole point of this place is an empty kennel. Here is who left, and what we heard since.
        </p>
      </section>
      <section className='band wrap'>
        {animals.length === 0 && <p className='lead'>Nobody yet. The first photo will hang here.</p>}
        <ul className='homes'>
          {animals.map((animal, i) => {
            const hang = HANG[i % HANG.length]!;
            return (
              <li key={animal.id} style={{ gridColumn: hang.at }}>
                <Link to='/animals/$slug' params={{ slug: animal.slug }}>
                  {animal.photos[0] && <img {...photoSet(animal.photos[0], '(max-width: 640px) 92vw, 55vw')} loading={i < 2 ? 'eager' : 'lazy'} style={{ aspectRatio: hang.ratio }} />}
                  <div><h2 className='name'>{animal.name}</h2>
                  <p>{animal.wentTo}</p>
                  <p className='quiet'>{animal.adoptedAt ? dayOf(animal.adoptedAt) : ''}</p></div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </Page>
  );
}
