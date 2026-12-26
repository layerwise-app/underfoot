import { addDays, localDate } from '~/domain/dates';
import type { PublicAnimal, Species } from '~/domain/types';
import type { AnimalInput } from '~/server/staff';

export const SPECIES = [
  { value: 'dog', label: 'Dog' },
  { value: 'cat', label: 'Cat' },
  { value: 'rabbit', label: 'Rabbit' },
  { value: 'goat', label: 'Goat' }
] as const;
export const SEXES = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: '', label: 'Don’t know' }
] as const;

/** Floor to ears, in cm. Good enough until somebody finds the tape measure. */
export const SIZES: Record<Species, ReadonlyArray<{ value: string; label: string; cm: number }>> = {
  dog: [
    { value: 's', label: 'Under the knee', cm: 32 },
    { value: 'm', label: 'Knee', cm: 50 },
    { value: 'l', label: 'Above the knee', cm: 68 },
    { value: 'xl', label: 'Hip', cm: 84 }
  ],
  cat: [
    { value: 's', label: 'Kitten', cm: 18 },
    { value: 'm', label: 'Cat', cm: 32 },
    { value: 'l', label: 'A lot of cat', cm: 38 }
  ],
  rabbit: [
    { value: 's', label: 'Small', cm: 22 },
    { value: 'm', label: 'Large', cm: 34 }
  ],
  goat: [
    { value: 's', label: 'Small', cm: 60 },
    { value: 'm', label: 'Large', cm: 95 }
  ]
};

const DAYS = { weeks: 7, months: 30.44, years: 365.25 };
export type Unit = keyof typeof DAYS;
export const bornFrom = (count: number, unit: Unit) => addDays(localDate(new Date()), -Math.round(count * DAYS[unit]));

/** A careful first guess for everything nobody has asked yet. */
export const blank = (species: Species): AnimalInput => ({
  name: '',
  species,
  breed: '',
  sex: '',
  bornOn: '',
  weight: '',
  shoulderIn: 0,
  standsCm: SIZES[species][1]!.cm,
  faces: 'right',
  line: '',
  story: '',
  energy: 2,
  aloneHours: species === 'dog' ? 4 : 8,
  feeDollars: species === 'dog' ? 150 : 75,
  fit: { kidsFrom: 8, kidsWhy: 'We’re still finding out.', dogs: 'ask', dogsWhy: 'We’re still finding out.', cats: 'ask', catsWhy: 'We’re still finding out.', yard: 'nice', experience: false },
  day: []
});

export const toInput = (animal: PublicAnimal): AnimalInput => ({
  id: animal.id,
  name: animal.name,
  species: animal.species,
  breed: animal.breed,
  sex: animal.sex,
  bornOn: animal.bornOn,
  weight: animal.weight,
  shoulderIn: animal.shoulderIn,
  standsCm: animal.standsCm,
  faces: animal.faces,
  line: animal.line,
  story: animal.story,
  energy: animal.energy,
  aloneHours: animal.aloneHours,
  feeDollars: animal.feeDollars,
  fit: animal.fit,
  day: animal.day
});
