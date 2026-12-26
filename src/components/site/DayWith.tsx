import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { clock } from '~/domain/dates';
import { compareDays, DAY_END, DAY_START, KIND_LABEL, tidyDay, USUAL_DAY, type MyDay } from '~/domain/day';
import { dayPath, LINE, lineX } from '~/domain/day-line';
import type { PublicAnimal } from '~/domain/types';

const pct = (minute: number) => `${(lineX(minute) / LINE.width) * 100}%`;
const KNOBS: Array<{ key: keyof MyDay; label: string; short: string }> = [
  { key: 'up', label: 'You get up', short: 'Up' },
  { key: 'leave', label: 'You leave', short: 'Out' },
  { key: 'back', label: 'You’re back', short: 'Back' },
  { key: 'bed', label: 'You go to bed', short: 'Bed' }
];
const SAVED = 'underfoot.day';

export function DayWith({ animal }: { animal: PublicAnimal }) {
  const [mine, setMine] = useState<MyDay>(USUAL_DAY);
  const [at, setAt] = useState<number | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const holding = useRef<{ key: keyof MyDay | 'gone'; from: number; start: MyDay } | null>(null);
  const path = useMemo(() => dayPath(animal.day), [animal.day]);
  const clashes = useMemo(() => compareDays(animal, mine), [animal, mine]);
  const big = clashes.filter((clash) => clash.size === 'big').length;
  const many = animal.count > 1;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as MyDay | null;
      if (saved && ['up', 'leave', 'back', 'bed'].every((key) => Number.isFinite(saved[key as keyof MyDay]))) setMine(tidyDay(saved));
    } catch {
      // A blocked or broken store only means we start with a usual day.
    }
  }, []);
  const change = (next: MyDay) => {
    const tidy = tidyDay(next);
    setMine(tidy);
    try {
      localStorage.setItem(SAVED, JSON.stringify(tidy));
    } catch {
      // Not saved. It still works on this page.
    }
  };

  const minuteAt = (x: number) => {
    const box = track.current!.getBoundingClientRect();
    return DAY_START + Math.min(1, Math.max(0, (x - box.left) / box.width)) * (DAY_END - DAY_START);
  };
  const snap = (minute: number) => Math.round(minute / 15) * 15;
  const grab = (key: keyof MyDay | 'gone') => (event: PointerEvent<HTMLElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    holding.current = { key, from: minuteAt(event.clientX), start: mine };
  };
  const pull = (event: PointerEvent) => {
    const hold = holding.current;
    if (!hold) return;
    const now = minuteAt(event.clientX);
    if (hold.key === 'gone') {
      const by = snap(now - hold.from);
      const long = hold.start.back - hold.start.leave;
      const leave = Math.max(hold.start.up, Math.min(hold.start.leave + by, hold.start.bed - long));
      change({ ...hold.start, leave, back: leave + long });
      return;
    }
    // A knob stops at its neighbors.
    const order = KNOBS.map((knob) => knob.key);
    const i = order.indexOf(hold.key);
    const low = i > 0 ? mine[order[i - 1]!] : DAY_START;
    const high = i < 3 ? mine[order[i + 1]!] : DAY_END;
    change({ ...mine, [hold.key]: Math.min(high, Math.max(low, snap(now))) });
  };
  const drop = () => {
    holding.current = null;
  };
  const keys = (key: keyof MyDay) => (event: KeyboardEvent) => {
    const by = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageUp: 60, PageDown: -60 }[event.key];
    if (!by) return;
    event.preventDefault();
    const order = KNOBS.map((knob) => knob.key);
    const i = order.indexOf(key);
    const low = i > 0 ? mine[order[i - 1]!] : DAY_START;
    const high = i < 3 ? mine[order[i + 1]!] : DAY_END;
    change({ ...mine, [key]: Math.min(high, Math.max(low, mine[key] + by)) });
  };

  const now = at === null ? null : animal.day.find((part) => at >= part.start && at < part.end);
  const you = at === null ? '' : at < mine.up ? 'You’re asleep.' : at < mine.leave ? 'You’re home.' : at < mine.back ? 'You’re out.' : at < mine.bed ? 'You’re home again.' : 'You’re asleep.';
  const gone = mine.back - mine.leave;

  return (
    <section className='band wrap' aria-labelledby='day-title' id='day'>
      <h2 className='big' id='day-title'>
        A day with {animal.name}
      </h2>
      <p className='day-now' aria-live='off'>
        {at === null ? (
          <>
            <b>{clock(DAY_START)} to {clock(DAY_END)}.</b> Flat on the floor is a nap. The higher the leash, the more there is to do. The black block is you, being out.
          </>
        ) : (
          <>
            <b>{clock(Math.round(at / 5) * 5)}</b> {now ? `${KIND_LABEL[now.kind]}. ${now.label}.`.replace(/([.!?])\.$/, '$1') : 'Nothing planned.'} {you}
          </>
        )}
      </p>
      <div className='daybox'>
        <div
          className='dayline'
          ref={track}
          onPointerMove={(event) => setAt(minuteAt(event.clientX))}
          onPointerDown={(event) => setAt(minuteAt(event.clientX))}
          onPointerLeave={(event) => event.pointerType === 'mouse' && setAt(null)}
        >
          <svg viewBox={`0 0 ${LINE.width} ${LINE.height}`} preserveAspectRatio='none' aria-hidden>
            <line x1='0' x2={LINE.width} y1={LINE.floor} y2={LINE.floor} stroke='var(--ink)' strokeWidth='3' vectorEffect='non-scaling-stroke' />
            <path d={path} fill='none' stroke='var(--poppy)' strokeWidth='7' strokeLinejoin='round' strokeLinecap='round' vectorEffect='non-scaling-stroke' />
            {clashes
              .filter((clash) => clash.size === 'big')
              .map((clash, i) => (
                <line key={i} x1={lineX(clash.at)} x2={lineX(clash.at)} y1='8' y2={LINE.height + 30} stroke='var(--ink)' strokeWidth='3' strokeDasharray='3 7' vectorEffect='non-scaling-stroke' />
              ))}
            {at !== null && <line x1={lineX(at)} x2={lineX(at)} y1='0' y2={LINE.height} stroke='var(--ink)' strokeWidth='2' vectorEffect='non-scaling-stroke' />}
          </svg>
        </div>
        <div className='mine' role='group' aria-label='Your day'>
          <div className='mine-track' />
          <span className='mine-off' style={{ left: 0, width: pct(mine.up) }} />
          <span className='mine-off' style={{ left: pct(mine.bed), right: 0 }} />
          {gone > 0 && (
            <span
              className='mine-gone'
              style={{ left: pct(mine.leave), width: `${(gone / (DAY_END - DAY_START)) * 100}%` }}
              onPointerDown={grab('gone')}
              onPointerMove={pull}
              onPointerUp={drop}
              onPointerCancel={drop}
            >
              {gone >= 150 ? `Out ${gone / 60} hours`.replace(/\.(25|5|75)\d*/, (_, q: string) => ({ '25': '¼', '5': '½', '75': '¾' })[q] ?? '') : ''}
            </span>
          )}
          {KNOBS.map(({ key, label, short }) => (
            <button
              key={key}
              type='button'
              role='slider'
              className='knob'
              data-label={`${short} ${clock(mine[key]).replace(' AM', 'a').replace(' PM', 'p')}`}
              data-key={key}
              aria-label={label}
              aria-valuemin={DAY_START}
              aria-valuemax={DAY_END}
              aria-valuenow={mine[key]}
              aria-valuetext={clock(mine[key])}
              style={{ left: pct(mine[key]) }}
              onPointerDown={grab(key)}
              onPointerMove={pull}
              onPointerUp={drop}
              onPointerCancel={drop}
              onKeyDown={keys(key)}
            />
          ))}
        </div>
      </div>
      <p className='lead' style={{ margin: '34px 0 0' }} role='status'>
        <strong>
          {clashes.length === 0
            ? `Your day and ${animal.name}’s fit. We checked twice.`
            : big === 0
              ? `Close. ${clashes.length === 1 ? '1 small thing' : `${clashes.length} small things`} to sort out.`
              : `${big === 1 ? '1 time' : `${big} times`} where this doesn’t work yet.`}
        </strong>{' '}
        <span className='needs-js'>Slide the 4 red handles to your own times.</span>
        <span className='no-js'>This is for somebody who gets up at 7 AM and is out from 8:30 AM to 5:30 PM.</span>
      </p>
      {clashes.length > 0 && (
        <ul className='clashes'>
          {clashes.map((clash, i) => (
            <li key={i} className={clash.size === 'big' ? 'is-big' : undefined}>
              <time>{clock(clash.at)}</time>
              <span>{clash.text}</span>
            </li>
          ))}
        </ul>
      )}
      <details className='whole-day'>
        <summary>{many ? 'Their' : `${animal.name}’s`} whole day, in words</summary>
        <ul className='day-list'>
          {animal.day.map((part) => (
            <li key={part.start}>
              <time>{clock(part.start)}</time>
              <span>
                <b>{KIND_LABEL[part.kind]}.</b> {part.label}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
