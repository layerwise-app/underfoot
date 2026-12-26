import { readAnimalFile, type AnimalFile } from './animal-file';
import { addDays, localDate, zonedToUtc } from './dates';

/** The sample shelter, from the plain files in /sample. The database and the
 * demo in the browser both start from here. */

type SamplePhotos = {
  photos: Array<{ src: string; width: number; height: number }>;
  cutout?: { src: string; ratio: number };
  face?: { src: string; ratio: number; share: number };
};

export const animalFiles = import.meta.glob<string>('../../sample/animals/*.md', { query: '?raw', import: 'default', eager: true });
export const homeFiles = import.meta.glob<string>('../../sample/home/*.md', { query: '?raw', import: 'default', eager: true });
export const photoFiles = import.meta.glob<SamplePhotos>('../../sample/photos/*.json', { import: 'default', eager: true });

const slugOf = (path: string) => path.split('/').pop()!.replace(/\.\w+$/, '');
/** Gravy goes first, then the order of these names, then the alphabet. */
const FRONT = ['gravy', 'cheddar-and-smoke', 'loretta', 'deputy', 'moses', 'butter', 'casserole', 'hank', 'pudding', 'grandpa-joe', 'huck', 'marge', 'beans', 'ranger', 'licorice'];

export function sampleAnimals(): AnimalFile[] {
  return Object.entries({ ...animalFiles, ...homeFiles })
    .map(([path, source]) => readAnimalFile(slugOf(path), source))
    .sort((a, b) => {
      const place = (slug: string) => (FRONT.indexOf(slug) + 1 || 99);
      return place(a.slug) - place(b.slug) || a.slug.localeCompare(b.slug);
    });
}

export function samplePhotos(slug: string): SamplePhotos {
  return photoFiles[`../../sample/photos/${slug}.json`] ?? { photos: [] };
}

/** Rows for the database, and for the demo in the browser. */
export function sampleRows(now: Date) {
  const today = localDate(now);
  return sampleAnimals().map((file, order) => {
    const pictures = samplePhotos(file.slug);
    const id = `sample-${file.slug}`;
    const wentOn = file.wentDays ? addDays(today, -file.wentDays) : null;
    const alt = file.alts[0] ?? `${file.name}, ${file.breed}`;
    const photos = [
      ...pictures.photos.map((p, i) => ({ kind: 'photo', src: p.src, alt: file.alts[i] ?? alt, width: p.width, height: p.height, share: 0, position: i })),
      ...(pictures.cutout
        ? [{ kind: 'cutout', src: pictures.cutout.src, alt, width: Math.round(pictures.cutout.ratio * 1000), height: 1000, share: 0, position: 0 }]
        : []),
      ...(pictures.face
        ? [{ kind: 'face', src: pictures.face.src, alt: `${file.name}’s face, up close`, width: Math.round(pictures.face.ratio * 1000), height: 1000, share: Math.round(pictures.face.share * 1000), position: 0 }]
        : []),
      ...(pictures.photos.length
        ? [{ kind: 'share', src: `/animals/${file.slug}/share`, alt: `${file.name}. ${alt}`, width: 1200, height: 630, share: 0, position: 0 }]
        : [])
    ].map((photo, i) => ({ id: `${id}-p${i}`, animalId: id, ...photo }));
    return {
      id,
      order,
      slug: file.slug,
      name: file.name,
      count: file.count,
      species: file.species,
      breed: file.breed,
      sex: file.sex,
      bornOn: addDays(today, -file.ageDays),
      weight: file.weight,
      shoulderIn: file.shoulderIn,
      standsCm: file.standsCm,
      faces: file.faces,
      line: file.line,
      story: file.story,
      energy: file.energy,
      aloneHours: file.aloneHours,
      fit: file.fit,
      feeDollars: file.feeDollars,
      resident: file.resident,
      status: file.status,
      arrivedOn: addDays(today, -file.arrivedDays),
      adoptedAt: wentOn ? Math.floor(zonedToUtc(wentOn, '14:00').getTime() / 1000) : null,
      wentTo: file.wentTo,
      photos,
      day: file.day.map((part, i) => ({ id: `${id}-d${i}`, animalId: id, ...part }))
    };
  });
}

const HELPERS = ['Dana', 'Luis', 'Mei', 'Sam', 'Tasha', 'Cole', 'Ines', 'Bo'];
/** The sample volunteers who already signed up, the same ones every time. */
export function sampleSignups(shifts: Array<{ id: string; date: string; places: number }>) {
  return shifts.flatMap((shift) => {
    const seed = [...shift.id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7);
    const taken = seed % (shift.places + 1);
    return Array.from({ length: taken }, (_, i) => ({
      id: `sample-${shift.id}-${i + 1}`,
      shiftId: shift.id,
      volunteerId: `sample-helper-${(seed + i) % HELPERS.length}`,
      place: i + 1
    }));
  });
}
export const sampleHelpers = () =>
  HELPERS.map((name, i) => ({
    id: `sample-helper-${i}`,
    name,
    email: `${name.toLowerCase()}@volunteer.example`,
    phone: `(918) 555-01${40 + i}`
  }));
