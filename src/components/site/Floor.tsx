import { Link } from '@tanstack/react-router';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ageLabel, plural, type OpenLabel } from '~/domain/dates';
import { inches, THINGS } from '~/domain/size';
import type { FloorAnimal } from '~/server/public';
import { calm } from './going-home';
import { standing } from './pics';
import { TopLine } from './Shell';

const sized = (cm: number, ratio: number) =>
  ({ height: `calc(var(--cm) * ${cm})`, width: `calc(var(--cm) * ${(cm * ratio).toFixed(1)})` }) as CSSProperties;

function Thing({ which }: { which: keyof typeof THINGS }) {
  const thing = THINGS[which];
  return (
    <li className={`thing is-${which}`} style={sized(thing.cm, thing.ratio)}>
      <img src={thing.src} alt='' draggable={false} loading='lazy' />
      <span>{thing.label}</span>
    </li>
  );
}

/** Where the lead animal stands: right of the words, or in the middle of a phone. */
const focusOf = (el: HTMLElement) => parseFloat(getComputedStyle(el).scrollPaddingLeft) || el.clientWidth / 2;
const toFocus = (el: HTMLElement, item: HTMLElement) => el.scrollTo({ left: item.offsetLeft + item.offsetWidth / 2 - focusOf(el), behavior: calm() ? 'auto' : 'smooth' });

const aboutOf = (animal: FloorAnimal, today: string) =>
  `${animal.species === 'dog' ? animal.breed : `${animal.breed} ${animal.species}`.replace(/\b(\w+) \1\b/i, '$1')}, ${ageLabel(animal.bornOn, today)}.`;
const lineOf = (animal: FloorAnimal) => (animal.status === 'adopted' ? animal.wentTo : animal.line);
const meetOf = (animal: FloorAnimal) =>
  animal.status === 'adopted' ? 'Read the story' : animal.count > 1 ? 'Meet both' : `Meet ${animal.name.split(' ')[0] === 'Mayor' ? 'the mayor' : animal.name}`;
const longest = (animals: FloorAnimal[], length: (animal: FloorAnimal) => number) => [...animals].sort((a, b) => length(b) - length(a)).slice(0, 4);

const AFTER: Record<number, keyof typeof THINGS> = { 0: 'boots', 3: 'door', 8: 'sofa' };

export function Floor({ animals, today, open, total }: { animals: FloorAnimal[]; today: string; open: OpenLabel; total: number }) {
  const words = useRef<HTMLElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const drag = useRef({ on: false, x: 0, last: 0, at: 0, speed: 0, moved: false, frame: 0 });
  const [lead, setLead] = useState(0);
  const [ends, setEnds] = useState({ start: true, end: false });
  const animal = animals[lead] ?? animals[0]!;

  const look = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const focus = el.scrollLeft + focusOf(el);
    let best = 0;
    let near = Infinity;
    let front: HTMLElement | null = null;
    el.querySelectorAll<HTMLElement>('[data-place]').forEach((item, index) => {
      const off = Math.abs(item.offsetLeft + item.offsetWidth / 2 - focus);
      if (off < near) {
        near = off;
        best = index;
        front = item;
      }
    });
    setLead(best);
    // Nothing tall goes behind the words: it fades out before it gets there.
    const texts = [...words.current!.querySelectorAll('[data-words]')].map((text) => text.getBoundingClientRect());
    el.querySelectorAll<HTMLElement>(':scope > li').forEach((item) => {
      const box = item.getBoundingClientRect();
      const top = Math.min(box.top, item.querySelector(':scope > span')?.getBoundingClientRect().top ?? box.top);
      const first = item === front;
      // The lead animal, once it stands in its place, is never hidden.
      const stands = first && near < 8;
      let gap = Infinity;
      for (const text of texts)
        if (text.width > 0 && top < text.bottom + (first ? 0 : 6)) gap = Math.min(gap, box.left - text.right);
      item.classList.toggle('is-off', !stands && gap < (first ? 2 : 22));
    });
    setEnds({ start: el.scrollLeft < 4, end: best >= el.querySelectorAll('[data-place]').length - 1 });
  }, []);

  useEffect(() => {
    const el = row.current!;
    let frame = 0;
    let rest = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      clearTimeout(rest);
      // Stopped halfway, with the animal under the words: finish the step.
      rest = window.setTimeout(() => {
        const item = el.querySelector<HTMLElement>('.is-lead.is-off');
        if (item && !drag.current.on) toFocus(el, item);
      }, 300);
      frame = requestAnimationFrame(look);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    look();
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(rest);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [look]);
  // Another name is wider or shorter, so look again.
  useLayoutEffect(look, [look, animal.name, animal.status]);

  const goTo = (index: number) => {
    const el = row.current;
    const item = el?.querySelectorAll<HTMLElement>('[data-place]')[index];
    if (el && item) toFocus(el, item);
  };

  // Mouse: grab the floor and pull. Touch uses the browser's own scrolling.
  const down = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    cancelAnimationFrame(drag.current.frame);
    drag.current = { on: true, x: event.clientX, last: event.clientX, at: performance.now(), speed: 0, moved: false, frame: 0 };
  };
  const move = (event: PointerEvent) => {
    const d = drag.current;
    if (!d.on) return;
    if (!d.moved) {
      if (Math.abs(event.clientX - d.x) < 5) return;
      d.moved = true;
      row.current!.setPointerCapture(event.pointerId);
      row.current!.classList.add('is-held');
    }
    const now = performance.now();
    const by = event.clientX - d.last;
    row.current!.scrollLeft -= by;
    d.speed = 0.7 * d.speed + 0.3 * (by / Math.max(1, now - d.at));
    d.last = event.clientX;
    d.at = now;
  };
  const up = () => {
    const d = drag.current;
    if (!d.on) return;
    d.on = false;
    row.current!.classList.remove('is-held');
    if (!d.moved || calm() || performance.now() - d.at > 80) return;
    let before = performance.now();
    const glide = (now: number) => {
      const step = now - before;
      before = now;
      row.current!.scrollLeft -= d.speed * step;
      d.speed *= Math.exp(-step / 380);
      if (Math.abs(d.speed) > 0.02) d.frame = requestAnimationFrame(glide);
    };
    d.frame = requestAnimationFrame(glide);
  };

  const firstPic = animals[0] && standing(animals[0]);
  const half = firstPic ? (animals[0]!.standsCm * firstPic.ratio) / 2 : 30;
  // On a phone the words are above the floor. The longest ones hold the space,
  // so the scale of the row stays the same from 1 animal to the next.
  const tallest = Math.max(...animals.map((item) => item.standsCm));
  const lines = longest(animals, (item) => lineOf(item)?.length ?? 0);
  const acts = longest(animals, (item) => aboutOf(item, today).length + 2 * meetOf(item).length);
  return (
    <section className='floor' style={{ '--tall': tallest } as CSSProperties} ref={words} aria-label='The animals, at their real size'>
      <TopLine open={open} />
      <div className='floor-say'>
        <h1>
          <span data-words>{plural(total, 'animal')} live in an old feed store in Tulsa. Meet</span>
        </h1>
        <span className='floor-name name' data-words style={{ '--len': Math.max(5, animal.name.length) } as CSSProperties}>
          {animal.name}
        </span>
      </div>
      <div className='floor-more'>
        <p className='floor-line'>
          <span data-words>{lineOf(animal)}</span>
          {lines.map((item) => (
            <span key={item.id} className='floor-room' aria-hidden data-nosnippet>
              {lineOf(item)}
            </span>
          ))}
        </p>
        <div className='floor-acts'>
          <p className='floor-act' data-words>
            <Link className='btn' to='/animals/$slug' params={{ slug: animal.slug }}>
              {meetOf(animal)}
            </Link>
            <span className='floor-size'>
              {aboutOf(animal, today)}{' '}
              <span className='tel'>Stands {inches(animal.standsCm)} in.</span>
            </span>
          </p>
          {acts.map((item) => (
            <p key={item.id} className='floor-act floor-room' aria-hidden data-nosnippet>
              <span className='btn'>{meetOf(item)}</span>
              <span className='floor-size'>
                {aboutOf(item, today)} <span className='tel'>Stands {inches(item.standsCm)} in.</span>
              </span>
            </p>
          ))}
        </div>
        <div className='floor-hint' data-words>
          <button type='button' className='step-btn' aria-label='The animal before' disabled={ends.start && lead === 0} onClick={() => goTo(Math.max(0, lead - 1))}>
            <Arrow left />
          </button>
          <button type='button' className='step-btn' aria-label='The next animal' disabled={ends.end} onClick={() => goTo(Math.min(animals.length - 1, lead + 1))}>
            <Arrow />
          </button>
          <span>Real sizes, side by side. Drag the floor.</span>
        </div>
      </div>
      <div className='floor-stage'>
        <ul
          className='floor-row'
          style={{ '--half': half.toFixed(1) } as CSSProperties}
          ref={row}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onDragStart={(event) => event.preventDefault()}
          onClickCapture={(event) => {
            if (drag.current.moved) {
              event.preventDefault();
              event.stopPropagation();
              drag.current.moved = false;
            }
          }}
          onKeyDown={(event) => {
            const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
            if (!by) return;
            event.preventDefault();
            const next = Math.min(animals.length - 1, Math.max(0, lead + by));
            goTo(next);
            row.current?.querySelectorAll<HTMLElement>('[data-place] a')[next]?.focus({ preventScroll: true });
          }}
        >
          {animals.map((item, index) => {
            const pic = standing(item);
            return (
              <Fragment key={item.id}>
                <li data-place className={index === lead ? 'is-lead' : undefined}>
                  {item.status === 'adopted' || !pic ? (
                    <Link to='/animals/$slug' params={{ slug: item.slug }} className='gone' style={pic ? ({ minWidth: sized(item.standsCm, pic.ratio).width } as CSSProperties) : undefined}>
                      <b>{item.name}</b>
                      {item.status === 'adopted' ? item.wentTo : 'Is still waiting for a photo.'}
                    </Link>
                  ) : (
                    <Link
                      to='/animals/$slug'
                      params={{ slug: item.slug }}
                      className='stand'
                      data-animal={item.id}
                      draggable={false}
                      style={sized(item.standsCm, pic.ratio)}
                      aria-label={`${item.name}, ${item.breed}, ${ageLabel(item.bornOn, today)}, stands ${inches(item.standsCm)} inches high`}
                    >
                      <span className='stand-tag'>{item.name}</span>
                      <span className='stride'>
                        <img src={pic.src} srcSet={`${pic.small} 1x, ${pic.src} 2x`} alt={pic.alt} draggable={false} loading={index < 5 ? 'eager' : 'lazy'} fetchPriority={index === 0 ? 'high' : undefined} />
                      </span>
                    </Link>
                  )}
                </li>
                {AFTER[index] && <Thing which={AFTER[index]} />}
              </Fragment>
            );
          })}
          <li className='floor-end' aria-hidden />
        </ul>
      </div>
    </section>
  );
}

export const Arrow = ({ left = false }: { left?: boolean }) => (
  <svg width='22' height='22' viewBox='0 0 22 22' aria-hidden style={left ? { transform: 'scaleX(-1)' } : undefined}>
    <path d='M2 11h17M12 4l7 7-7 7' fill='none' stroke='currentColor' strokeWidth='3' />
  </svg>
);
