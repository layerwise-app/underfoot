import { DAY_END, DAY_START } from './day';
import type { DayKind, DayPart } from './types';

/** The day as 1 leash. It lies on the floor for a nap, and the more there is
 * to do, the higher it goes. */
export const LINE = { width: 960, height: 200, floor: 176 };

const HEIGHT: Record<DayKind, number> = { nap: 0, meal: 46, meds: 46, people: 74, play: 124, walk: 100, bark: 156 };

export const lineX = (minute: number) =>
  ((Math.min(DAY_END, Math.max(DAY_START, minute)) - DAY_START) / (DAY_END - DAY_START)) * LINE.width;

export function dayPath(day: DayPart[]): string {
  const { floor, width } = LINE;
  let path = `M0 ${floor}`;
  let x = 0;
  const flat = (to: number) => {
    if (to > x) path += ` L${to.toFixed(1)} ${floor}`;
    x = Math.max(x, to);
  };
  for (const part of [...day].sort((a, b) => a.start - b.start)) {
    const from = Math.max(x, lineX(part.start));
    const to = Math.max(from, lineX(part.end));
    const high = HEIGHT[part.kind];
    if (to - from < 1) continue;
    flat(from);
    if (high === 0) {
      flat(to);
      continue;
    }
    const top = floor - high;
    if (part.kind === 'bark') {
      // Short and sharp, 1 spike for each 6 minutes.
      const spikes = Math.max(2, Math.round((to - from) / 6));
      const step = (to - from) / spikes;
      for (let i = 0; i < spikes; i++) path += ` L${(from + step * (i + 0.5)).toFixed(1)} ${top + (i % 2) * 34} L${(from + step * (i + 1)).toFixed(1)} ${i === spikes - 1 ? floor : floor - 30}`;
    } else if (part.kind === 'walk' || part.kind === 'play') {
      // Up, along, and back down. A loop has 1 swing for each half hour.
      const swings = Math.max(1, Math.round((part.end - part.start) / 30));
      const step = (to - from) / swings;
      for (let i = 0; i < swings; i++) {
        const a = from + step * i;
        const y0 = i === 0 ? floor : top + 34;
        const y1 = i === swings - 1 ? floor : top + 34;
        path += ` C${(a + step * 0.1).toFixed(1)} ${i === 0 ? top : y0 - 46} ${(a + step * 0.3).toFixed(1)} ${top} ${(a + step * 0.5).toFixed(1)} ${top} S${(a + step * 0.9).toFixed(1)} ${i === swings - 1 ? top : y1 - 46} ${(a + step).toFixed(1)} ${y1}`;
      }
    } else {
      const slope = Math.min(6, (to - from) / 3);
      path += ` L${(from + slope).toFixed(1)} ${top} L${(to - slope).toFixed(1)} ${top} L${to.toFixed(1)} ${floor}`;
    }
    x = to;
  }
  flat(width);
  return path;
}
