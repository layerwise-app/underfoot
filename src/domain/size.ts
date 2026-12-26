/** True size: everything on the floor shares 1 scale. Sizes are in cm. */

export const THINGS = {
  boots: { cm: 28, ratio: 0.8379, src: '/scene/boots.webp', label: 'Work boots, 11 in high' },
  door: { cm: 203, ratio: 0.5064, src: '/scene/door.webp', label: 'A door, 80 in high' },
  sofa: { cm: 137, ratio: 1.3964, src: '/scene/sofa.webp', label: 'The lobby sofa, 54 in high' }
} as const;

/** Pixels on the floor for something `cm` tall. */
export const floorPx = (cm: number, pxPerCm: number) => cm * pxPerCm;

/** A bank card is 85.6 mm wide everywhere in the world (ISO/IEC 7810 ID-1). */
export const CARD_MM = 85.6;
export const CARD_RATIO = 85.6 / 53.98;

/** Screen pixels per real centimeter, once the card on screen matches. */
export const pxPerCmFromCard = (cardWidthPx: number) =>
  (cardWidthPx / CARD_MM) * 10;

/** Browsers say an inch is 96 px. It is a first guess, not a measurement. */
export const GUESS_CARD_PX = Math.round((CARD_MM / 25.4) * 96);

/** How big the face picture must be on screen to be life size. */
export function lifeSize(
  face: { ratio: number; share: number },
  standsCm: number,
  pxPerCm: number
) {
  const heightCm = standsCm * face.share;
  return {
    heightCm,
    widthCm: heightCm * face.ratio,
    height: heightCm * pxPerCm,
    width: heightCm * face.ratio * pxPerCm
  };
}

export const inches = (cm: number) => Math.round(cm / 2.54);
