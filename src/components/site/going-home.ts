import { useEffect, useRef, useState } from 'react';
import type { FloorAnimal } from '~/server/public';

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Walks 1 animal along the floor and out of the page, the way it faces.
 * With reduced motion it is simply gone. */
export async function walkOff(el: HTMLElement, faces: string): Promise<void> {
  if (calm()) return;
  const box = el.getBoundingClientRect();
  if (box.right < 0 || box.left > window.innerWidth) return;
  const left = faces === 'left';
  const way = left ? -(box.right + 40) : window.innerWidth - box.left + 40;
  const speed = 230 + box.height * 0.35;
  el.classList.add('is-walking');
  const walk = el.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${way}px)` }], {
    duration: Math.min(7000, Math.max(1600, (Math.abs(way) / speed) * 1000)),
    easing: 'cubic-bezier(.45, .05, .75, .9)',
    fill: 'forwards'
  });
  await walk.finished.catch(() => undefined);
}

type Status = Array<{ id: string; status: string; wentTo: string }>;

/** Keeps an open page in step with the shelter. When somebody goes home,
 * `leaving` says who walks right now. */
export function useFloor(first: FloorAnimal[]) {
  const [animals, setAnimals] = useState(first);
  const [leaving, setLeaving] = useState<string | null>(null);
  const now = useRef(animals);
  now.current = animals;

  useEffect(() => setAnimals(first), [first]);
  useEffect(() => {
    let stop = false;
    const look = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch('/api/floor');
        if (!response.ok || stop) return;
        const fresh = (await response.json()) as Status;
        const gone = fresh.filter((row) => row.status === 'adopted' && now.current.some((a) => a.id === row.id && a.status !== 'adopted'));
        setAnimals((list) =>
          list.map((animal) => {
            const row = fresh.find((item) => item.id === animal.id);
            return row && row.status !== 'adopted' && row.status !== animal.status ? { ...animal, status: row.status as FloorAnimal['status'] } : animal;
          })
        );
        for (const row of gone) {
          const el = document.querySelector<HTMLElement>(`[data-animal="${row.id}"]`);
          const animal = now.current.find((item) => item.id === row.id);
          if (el && animal) {
            setLeaving(row.id);
            const box = el.getBoundingClientRect();
            const row_ = el.closest<HTMLElement>('.floor-row');
            // Somebody leaving is worth a look, if the floor is on screen.
            if (row_ && row_.getBoundingClientRect().bottom > 200 && (box.left < 0 || box.right > window.innerWidth)) {
              row_.scrollTo({ left: row_.scrollLeft + box.left - (window.innerWidth - box.width) / 2, behavior: calm() ? 'auto' : 'smooth' });
              await new Promise((done) => setTimeout(done, calm() ? 0 : 900));
            }
            await walkOff(el, animal.faces);
          }
          if (stop) return;
          setAnimals((list) => list.map((item) => (item.id === row.id ? { ...item, status: 'adopted', wentTo: row.wentTo, adoptedAt: Date.now() } : item)));
          setLeaving(null);
        }
      } catch {
        // No connection. The page stays as it is and looks again later.
      }
    };
    const timer = setInterval(look, 15_000);
    window.addEventListener('focus', look);
    return () => {
      stop = true;
      clearInterval(timer);
      window.removeEventListener('focus', look);
    };
  }, []);
  return { animals, leaving };
}
