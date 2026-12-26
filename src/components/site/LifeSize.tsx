import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { CARD_RATIO, CARD_MM, GUESS_CARD_PX, inches, lifeSize, pxPerCmFromCard } from '~/domain/size';
import type { PublicAnimal } from '~/domain/types';
import { fileOf } from './pics';

const SAVED = 'underfoot.card';

/** Hold a bank card to the screen, match its width, and the page knows how
 * big a centimeter is here. On a phone the card stands upright. */
export function LifeSize({ animal }: { animal: PublicAnimal }) {
  // Without a close-up, the whole animal at life size does it too.
  const whole = !animal.face && animal.cutout ? { ...animal.cutout, src: fileOf(animal.cutout.src, '.webp'), share: 1 } : null;
  const face = animal.face ?? whole;
  const [card, setCard] = useState(GUESS_CARD_PX);
  const [measured, setMeasured] = useState(false);
  const [upright, setUpright] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const pull = useRef<{ x: number; card: number } | null>(null);

  useEffect(() => {
    const look = () => setUpright((box.current?.clientWidth ?? 600) < 420);
    look();
    window.addEventListener('resize', look);
    try {
      const saved = Number(localStorage.getItem(SAVED));
      if (saved >= 180 && saved <= 720) {
        setCard(saved);
        setMeasured(true);
      }
    } catch {
      // Nothing saved.
    }
    return () => window.removeEventListener('resize', look);
  }, []);

  // Start in the middle of the face, not at an ear.
  useEffect(() => {
    const el = view.current;
    if (!el) return;
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
  }, [card, upright]);

  if (!face) return null;
  const change = (next: number) => {
    const width = Math.min(720, Math.max(180, next));
    setCard(width);
    setMeasured(true);
    try {
      localStorage.setItem(SAVED, String(Math.round(width * 10) / 10));
    } catch {
      // Not saved. It still works on this page.
    }
  };
  const scale = pxPerCmFromCard(card);
  const size = lifeSize({ ratio: face.width / face.height, share: face.share }, animal.standsCm, scale);
  // On screen the card is as wide as its long side, or its short side upright.
  const wide = upright ? card / CARD_RATIO : card;
  const factor = upright ? CARD_RATIO : 1;
  return (
    <section className='wall band wrap' aria-labelledby='life-title' id='life-size'>
      <h2 className='big' id='life-title'>
        {animal.name}, at life size
      </h2>
      <div className='life'>
        <div ref={box}>
          <p className='lead' style={{ marginTop: 0 }}>
            Hold a bank card flat against the screen{upright ? ', standing up' : ''}. Drag the red edge until the black shape is as wide as the card. They’re {CARD_MM} mm by 54 mm everywhere in the world.
          </p>
          <div className='needs-js'>
            <div className='card-shape' style={{ width: wide, aspectRatio: upright ? 1 / CARD_RATIO : CARD_RATIO, borderRadius: upright ? '5.9% / 3.7%' : undefined }}>
              <p>Put the card here. We don’t need the number.</p>
              <button
                type='button'
                className='card-grip'
                tabIndex={-1}
                aria-hidden
                onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  pull.current = { x: event.clientX, card };
                }}
                onPointerMove={(event) => pull.current && change(pull.current.card + (event.clientX - pull.current.x) * factor)}
                onPointerUp={() => (pull.current = null)}
                onPointerCancel={() => (pull.current = null)}
              />
            </div>
            <label style={{ display: 'block', marginTop: 22 }}>
              <strong>Width of the card on this screen</strong>
              <input className='slide' type='range' min={180} max={720} step={1} value={Math.round(card)} aria-valuetext={`${Math.round(card)} pixels`} onChange={(event) => change(Number(event.target.value))} />
            </label>
          </div>
        </div>
        <figure style={{ margin: 0 }}>
          <div className='life-view' ref={view} tabIndex={0} role='group' aria-label={`${animal.name} at life size. Scroll to see all of it.`}>
            {/* A close-up ends in a straight cut behind the head. That side goes to the edge of the view. */}
            <img src={face.src} alt={face.alt} loading='lazy' style={{ width: size.width, height: size.height, marginLeft: animal.faces === 'left' ? 'auto' : undefined }} />
          </div>
          <figcaption style={{ marginTop: 14 }}>
            <strong>{measured ? 'This is the real size.' : 'This is a guess until you measure.'}</strong> {whole ? 'From the floor to the ears' : 'From the bottom to the top of the photo'} is {Math.round(size.heightCm)} cm, or {inches(size.heightCm)} in. Put your hand next to it.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
