import { Link } from '@tanstack/react-router';
import type { CSSProperties } from 'react';
import { ageLabel } from '~/domain/dates';
import type { Match } from '~/domain/match';
import { STATUS_LABEL } from '~/domain/types';
import type { FloorAnimal } from '~/server/public';
import { standing } from './pics';

const what = (animal: FloorAnimal) =>
  animal.breed.toLowerCase().includes(animal.species) || animal.species === 'dog' ? animal.breed : `${animal.breed} ${animal.species}`;

/** 1 animal on the wall, in its real size next to the others. */
export function Shelf({ animal, today, match }: { animal: FloorAnimal; today: string; match?: Match }) {
  const pic = standing(animal);
  const gone = animal.status === 'adopted';
  const wide = pic ? animal.standsCm * pic.ratio : 60;
  return (
    <li className='shelf' style={{ '--w': `max(var(--shelf-min), calc(var(--cm) * ${wide.toFixed(1)} + 40px))`, viewTransitionName: `a-${animal.slug}` } as CSSProperties}>
      <Link to='/animals/$slug' params={{ slug: animal.slug }}>
        <span className='shelf-stand'>
          {pic && !gone && (
            <span data-animal={animal.id} style={{ display: 'block', height: `calc(var(--cm) * ${animal.standsCm})`, width: `calc(var(--cm) * ${wide.toFixed(1)})` }}>
              <span className='stride' style={{ display: 'block' }}>
                <img src={pic.src} srcSet={`${pic.small} 1x, ${pic.src} 2x`} alt={pic.alt} loading='lazy' />
              </span>
            </span>
          )}
        </span>
        <span className='shelf-say' style={{ display: 'block' }}>
          <h3 className='name'>{animal.name}</h3>
          <p>{gone ? animal.wentTo : animal.line}</p>
          <p className='shelf-facts'>
            {what(animal)}, {ageLabel(animal.bornOn, today)}
            {animal.resident ? '. Works here' : animal.status === 'available' ? '' : `. ${STATUS_LABEL[animal.status]}`}
          </p>
          {match && match.verdict !== 'open' && !gone && (
            <p className={`shelf-why mark-${match.verdict}`}>{match.why.join(' ')}</p>
          )}
        </span>
      </Link>
    </li>
  );
}
