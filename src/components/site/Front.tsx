import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link } from '@tanstack/react-router';
import { plural } from '~/domain/dates';
import type { Match } from '~/domain/match';
import type { FloorAnimal } from '~/server/public';
import { calm } from './going-home';
import { standing } from './pics';

/** Links past this place are off screen on most screens, so the Tab key skips them. */
const REACH = 6;

/** While somebody answers, everybody stands on the bottom bar at a small size,
 * the ones who fit first. Each tap makes them walk to their new place. */
export function Front({ near, ranked, asked, children }: { near: RefObject<HTMLElement | null>; ranked: { animal: FloorAnimal; match: Match }[]; asked: number; children: ReactNode }) {
  const [on, setOn] = useState(false);
  const row = useRef<HTMLUListElement>(null);
  const places = useRef(new Map<string, number>());

  useEffect(() => {
    const el = near.current;
    if (!el) return;
    const watch = new IntersectionObserver(([entry]) => setOn(entry!.isIntersecting), { rootMargin: '-18% 0px -34%' });
    watch.observe(el);
    return () => watch.disconnect();
  }, [near]);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-front', on);
    return () => {
      document.documentElement.removeAttribute('data-front');
    };
  }, [on]);

  const standingHere = ranked.filter(({ animal }) => animal.status !== 'adopted' && standing(animal));
  const order = standingHere.map(({ animal }) => animal.id).join();
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    el.scrollLeft = 0;
    const before = places.current;
    places.current = new Map();
    const edge = el.clientWidth;
    let waiting = 0;
    el.querySelectorAll<HTMLElement>('li').forEach((item) => {
      const left = item.offsetLeft;
      const id = item.dataset.id!;
      const old = before.get(id);
      places.current.set(id, left);
      if (old === undefined || calm() || (left > edge && old > edge)) return;
      // Nobody has to walk in from the far end: they line up at the edge of the screen.
      const from = (old > edge ? edge + 40 + waiting++ * 90 : old) - Math.min(left, edge + 60);
      if (Math.abs(from) < 2) return;
      const time = Math.min(1300, 480 + Math.abs(from) * 0.75);
      item.dataset.walk = from > 0 ? 'left' : 'right';
      item.animate([{ transform: `translateX(${from}px)` }, { transform: 'none' }], { duration: time, easing: 'cubic-bezier(.45,.05,.3,1)' }).finished.then(
        () => {
          delete item.dataset.walk;
        },
        () => {}
      );
    });
  }, [order]);

  const fits = ranked.filter((item) => item.match.verdict === 'fits').length;
  return (
    <section className='front' data-on={on || undefined} inert={!on} aria-label='Who fits so far'>
      <div className='front-say'>
        <p role='status'>
          {asked === 0 ? 'Tap an answer and watch them move.' : fits > 0 ? `${plural(fits, 'animal fits', 'animals fit')} your home.` : 'Nobody fits without a talk. The closest are in front.'}
        </p>
        {children}
      </div>
      <ul ref={row}>
        {standingHere.map(({ animal, match }, index) => {
          const pic = standing(animal)!;
          return (
            <li key={animal.id} data-id={animal.id} data-faces={animal.faces} className={match.verdict === 'fits' ? 'is-fit' : undefined}>
              <Link to='/animals/$slug' params={{ slug: animal.slug }} tabIndex={index < REACH ? undefined : -1} aria-hidden={index < REACH ? undefined : true}>
                <b>{animal.name}</b>
                <span className='stride' style={{ height: `calc(var(--cm) * ${animal.standsCm})`, width: `calc(var(--cm) * ${(animal.standsCm * pic.ratio).toFixed(1)})` }}>
                  <img src={pic.small} alt='' draggable={false} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
