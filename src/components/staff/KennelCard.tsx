import { renderSVG } from 'uqr';
import { shelter } from '~/shelter.config';
import { ageLabel, localDate } from '~/domain/dates';
import { livesWith } from '~/domain/facts';
import { standing } from '~/components/site/pics';
import { To, useRead, Wait } from './kit';

/** 1 page for the kennel door. No notes and no medicine: visitors read it. */
export function KennelCard({ id }: { id: string }) {
  const { data, problem, again } = useRead('animal.get', { id });
  if (!data) return <Wait problem={problem} again={again} />;
  const { animal } = data;
  const pic = standing({ ...animal, photo: animal.photos[0] });
  const link = `${window.location.origin}/animals/${animal.slug}`;
  return (
    <div className='card-page'>
      <p className='card-tools'>
        <button type='button' className='btn' onClick={() => window.print()}>
          Print
        </button>
        <To to={`animals/${id}`} className='btn btn-line'>
          Back to {animal.name}
        </To>
      </p>
      <article className='kennel'>
        <h1 className='name' style={{ fontSize: `min(150px, ${Math.round(1000 / Math.max(5, animal.name.length))}px)` }}>
          {animal.name}
        </h1>
        <p className='kennel-line'>{animal.line}</p>
        <div className='kennel-stand'>{pic && <img src={pic.src} alt={pic.alt} />}</div>
        <div className='kennel-foot'>
          <dl>
            <div>
              <dt>{animal.breed}</dt>
              <dd>
                {[animal.sex, ageLabel(animal.bornOn, localDate(new Date())), animal.weight].filter(Boolean).join(', ')}
              </dd>
            </div>
            {livesWith(animal)
              .slice(0, 4)
              .map((fact) => (
                <div key={fact.what}>
                  <dt>{fact.what}</dt>
                  <dd>{fact.word}</dd>
                </div>
              ))}
          </dl>
          <figure>
            <div role='img' aria-label={`QR code for ${link}`} dangerouslySetInnerHTML={{ __html: renderSVG(link, { border: 0, ecc: 'M' }) }} />
            <figcaption>{shelter.name}. Scan me.</figcaption>
          </figure>
        </div>
      </article>
    </div>
  );
}
