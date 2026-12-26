import { plural } from '~/domain/dates';

/** 1 bar for each person a shift can use. Black bars are taken. */
export function Places({ taken, places }: { taken: number; places: number }) {
  const free = Math.max(0, places - taken);
  return (
    <>
      <span className='places' aria-hidden>
        {Array.from({ length: places }, (_, i) => (
          <i key={i} className={i < taken ? undefined : 'is-free'} />
        ))}
      </span>
      {free === 0 ? 'Full.' : `${plural(free, 'place')} free.`}
    </>
  );
}
