import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import type { CSSProperties } from 'react';
import { shelter } from '~/shelter.config';
import { ageLabel, daysBetween, dayOf, plural } from '~/domain/dates';
import { livesWith } from '~/domain/facts';
import { inches } from '~/domain/size';
import { STATUS_LABEL } from '~/domain/types';
import { DayWith } from '~/components/site/DayWith';
import { LifeSize } from '~/components/site/LifeSize';
import { photoSet, standing } from '~/components/site/pics';
import { Page, TopLine } from '~/components/site/Shell';
import { getAnimal } from '~/lib/api/public.functions';
import { crumbs } from '~/lib/shelter-ld';
import { siteUrl } from '~/lib/site';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/animals/$slug')({
  loader: async ({ params }) => {
    const found = await getAnimal({ data: { slug: params.slug } });
    if (!found) throw notFound();
    return found;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return seo({ title: `Nobody here: ${shelter.name}`, noindex: true });
    const { animal, today } = loaderData;
    const gone = animal.status === 'adopted';
    const path = `/animals/${animal.slug}`;
    const image = animal.share ? `${animal.share.src}.jpg` : undefined;
    const description = gone ? `${animal.name} went home. ${animal.wentTo}` : `${animal.line} ${animal.breed}, ${ageLabel(animal.bornOn, today)}, at ${shelter.name} in Tulsa.`;
    return seo({
      title: gone ? `${animal.name} went home: ${shelter.name}` : `${animal.name}, ${animal.breed}: ${shelter.name}`,
      description,
      path,
      image,
      imageAlt: animal.share?.alt,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'ItemPage',
          name: animal.name,
          url: siteUrl(path),
          description,
          ...(image ? { primaryImageOfPage: { '@type': 'ImageObject', url: siteUrl(image) } } : {}),
          mainEntity: { '@type': 'Thing', name: animal.name, description: animal.line, ...(image ? { image: siteUrl(image) } : {}) }
        },
        crumbs(['Animals', '/animals'], [animal.name, path])
      ]
    });
  },
  component: AnimalPage
});

function AnimalPage() {
  const { animal, today, next } = Route.useLoaderData();
  const pic = standing({ ...animal, photo: animal.photos[0] });
  const gone = animal.status === 'adopted';
  const many = animal.count > 1;
  const [main, ...more] = animal.photos;
  const canAsk = !gone && !animal.resident;
  const waits = daysBetween(animal.arrivedOn, today);
  return (
    <Page
      key={animal.id}
      top={false}
      act={
        canAsk ? (
          <Link to='/adopt/$slug' params={{ slug: animal.slug }} className='bar-act'>
            <span>
              Ask<span className={animal.name.length > 7 ? 'bar-for is-long' : 'bar-for'}> for {animal.name.length > 10 ? 'them' : animal.name}</span>
            </span>
          </Link>
        ) : undefined
      }
    >
      <section className='hero-animal'>
        <TopLine open={gone ? 'Went home' : animal.status === 'available' || animal.resident ? undefined : STATUS_LABEL[animal.status]} />
        <div className='wrap hero-body'>
          <h1 className='name' style={{ '--len': Math.max(4, animal.name.length) } as CSSProperties}>
            {animal.name}
          </h1>
          <div className='hero-in'>
            <div className='hero-say'>
              {gone ? (
                <p className='lead'>
                  <strong>
                    {animal.name} went home{animal.adoptedAt ? ` on ${dayOf(animal.adoptedAt)}` : ''}.
                  </strong>{' '}
                  {animal.wentTo}
                </p>
              ) : (
                <p className='lead'>
                  <strong>{animal.line}</strong>
                </p>
              )}
              {canAsk && (
                <p>
                  <Link to='/adopt/$slug' params={{ slug: animal.slug }} className='btn btn-poppy'>
                    Ask to adopt {many ? 'both' : animal.name}
                  </Link>
                </p>
              )}
              {animal.status === 'hold' && <p>Somebody has asked and is ahead of you. You can still ask. About 1 in 4 holds doesn’t work out.</p>}
              {animal.status === 'notready' && !animal.resident && <p>Not ready to leave yet. You can ask now, and we’ll call you first.</p>}
              {animal.status === 'foster' && <p>Living with a foster family right now. We’ll set up the meeting.</p>}
              {animal.resident && <p>Lives here for good and isn’t up for adoption. Visits are welcome. Saltines are expected.</p>}
              {gone && (
                <p>
                  <Link to='/animals' className='btn'>
                    See who is still here
                  </Link>
                </p>
              )}
            </div>
            <div className='hero-stand'>
              {pic && <img src={pic.src} alt={pic.alt} fetchPriority='high' width={Math.round(pic.ratio * 1000)} height={1000} />}
            </div>
          </div>
        </div>
        <dl className='facts'>
          {[
            ['Breed', animal.breed],
            ['Sex', animal.sex],
            [gone ? 'Would be' : 'Age', ageLabel(animal.bornOn, today)],
            ['Weight', animal.weight],
            ['Height', `${inches(animal.standsCm)} in to the ears`],
            ...(gone || animal.resident ? [] : [['Fee', animal.feeDollars ? `$${animal.feeDollars}${many ? ' for both' : ''}` : '$0']]),
            ...(gone ? [] : [['Here for', plural(waits, 'day')]])
          ]
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
      </section>

      <section className='band wrap'>
        <div className={main && main.height > main.width ? 'tale is-tall' : 'tale'}>
          {main && (
            <div className='tale-photo'>
              <img {...photoSet(main, '(max-width: 900px) 100vw, 58vw')} loading='lazy' />
              {more.length > 0 && (
                <div className='more-photos'>
                  {more.map((photo) => (
                    <div key={photo.src} style={{ '--r': (photo.width / photo.height).toFixed(3) } as CSSProperties}>
                      <img {...photoSet(photo, '(max-width: 900px) 50vw, 29vw')} loading='lazy' />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className='tale-text'>
            {animal.story.split(/\n\s*\n/).map((part) => (
              <p key={part.slice(0, 40)}>{part}</p>
            ))}
          </div>
        </div>
      </section>

      {!gone && !animal.resident && (
        <section className='wrap' style={{ paddingBottom: 'clamp(56px, 8vw, 120px)' }}>
          <h2 className='big'>Lives with</h2>
          <dl className='with'>
            {livesWith(animal).map((fact) => (
              <div key={fact.what}>
                <dt>{fact.what}</dt>
                <dd className='is-word'>{fact.word}</dd>
                <dd>{fact.why}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {!gone && <LifeSize animal={animal} />}
      {!gone && animal.day.length > 0 && <DayWith animal={animal} />}

      <section className='wrap' style={{ paddingBottom: 'clamp(56px, 8vw, 110px)', paddingTop: gone ? 0 : undefined }}>
        <p className='lead' style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 34px', margin: 0, alignItems: 'center' }}>
          {canAsk && (
            <Link to='/adopt/$slug' params={{ slug: animal.slug }} className='btn btn-poppy'>
              Ask to adopt {many ? 'both' : animal.name}
            </Link>
          )}
          {next && (
            <Link to='/animals/$slug' params={{ slug: next.slug }} className='link'>
              Next on the floor: {next.name}
            </Link>
          )}
          <Link to='/animals' className='link'>
            Everybody
          </Link>
        </p>
      </section>
    </Page>
  );
}
