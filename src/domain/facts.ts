import type { PublicAnimal } from './types';

export type Fact = { what: string; word: string; why: string };

/** Who and what this animal can live with, in 1 word and 1 reason. */
export function livesWith(animal: Pick<PublicAnimal, 'fit' | 'aloneHours' | 'energy' | 'species' | 'count'>): Fact[] {
  const { fit } = animal;
  const word = { yes: 'Yes', ask: 'Maybe', no: 'No' } as const;
  const indoors = animal.species === 'cat' || animal.species === 'rabbit';
  return [
    { what: 'Children', word: fit.kidsFrom === null ? 'No' : fit.kidsFrom === 0 ? 'Yes' : `${fit.kidsFrom} and up`, why: fit.kidsWhy },
    { what: 'Dogs', word: word[fit.dogs], why: fit.dogsWhy },
    { what: 'Cats', word: word[fit.cats], why: fit.catsWhy },
    { what: 'Alone', word: `${animal.aloneHours} hours`, why: 'After that, somebody should come by.' },
    {
      what: 'A yard',
      word: { needed: 'Needed', nice: 'Nice', no: 'No need' }[fit.yard],
      why: indoors ? 'Lives indoors.' : { needed: 'With a fence, 5 ft or higher.', nice: 'Walks do the job too.', no: 'Walks are enough.' }[fit.yard]
    },
    ...(fit.experience ? [{ what: 'Experience', word: 'Needed', why: 'Not a first animal. We’ll show you what works, and it takes a few weeks.' }] : [])
  ];
}
