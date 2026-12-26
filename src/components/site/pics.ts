import type { FloorAnimal } from '~/server/public';
import type { Picture } from '~/domain/types';

/** The demo keeps its photos in the browser, as 1 file without sizes. */
export const fileOf = (src: string, end: string) => (src.startsWith('data:') ? src : `${src}${end}`);

export const photoSet = (picture: Picture, sizes: string) => ({
  src: fileOf(picture.src, '-960.webp'),
  srcSet: picture.src.startsWith('data:') ? undefined : `${picture.src}-480.webp 480w, ${picture.src}-960.webp 960w, ${picture.src}-1600.webp 1600w`,
  sizes,
  width: picture.width,
  height: picture.height,
  alt: picture.alt
});

export type Stand = { src: string; small: string; ratio: number; alt: string; board: boolean };

/** How an animal stands on the floor: cut out, or as a photo on a board
 * while nobody has made a cutout yet. */
export function standing(animal: Pick<FloorAnimal, 'cutout' | 'name' | 'breed'> & { photo?: Picture | null }): Stand | null {
  const { cutout, photo } = animal;
  if (cutout)
    return { src: fileOf(cutout.src, '.webp'), small: fileOf(cutout.src, '-s.webp'), ratio: cutout.width / cutout.height, alt: cutout.alt, board: false };
  if (photo) return { src: fileOf(photo.src, '-960.webp'), small: fileOf(photo.src, '-480.webp'), ratio: photo.width / photo.height, alt: photo.alt, board: true };
  return null;
}
