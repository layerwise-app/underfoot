export type Species = 'dog' | 'cat' | 'rabbit' | 'goat';
export type Status = 'available' | 'hold' | 'foster' | 'notready' | 'adopted';
export type Role = 'owner' | 'staff' | 'lead';

export const STATUS_LABEL: Record<Status, string> = {
  available: 'Available',
  hold: 'On hold',
  foster: 'In foster',
  notready: 'Not ready yet',
  adopted: 'Went home'
};

export const SPECIES_LABEL: Record<Species, string> = {
  dog: 'Dog',
  cat: 'Cat',
  rabbit: 'Rabbit',
  goat: 'Goat'
};

export type Answer = 'yes' | 'ask' | 'no';

/** What an animal can live with, and the reason in staff's own words. */
export type FitRule = {
  /** The youngest child that works: 0 is any age, null is no children. */
  kidsFrom: number | null;
  kidsWhy: string;
  dogs: Answer;
  dogsWhy: string;
  cats: Answer;
  catsWhy: string;
  yard: 'needed' | 'nice' | 'no';
  experience: boolean;
};

export const DAY_KINDS = [
  'walk',
  'meal',
  'meds',
  'play',
  'nap',
  'people',
  'bark'
] as const;
export type DayKind = (typeof DAY_KINDS)[number];

export type DayPart = {
  start: number;
  end: number;
  kind: DayKind;
  label: string;
};

export type Picture = {
  src: string;
  stored: boolean;
  alt: string;
  width: number;
  height: number;
};

/** An animal as everybody may see it. Nothing private belongs here. */
export type PublicAnimal = {
  id: string;
  slug: string;
  name: string;
  count: number;
  species: Species;
  breed: string;
  sex: string;
  bornOn: string;
  weight: string;
  shoulderIn: number;
  standsCm: number;
  faces: string;
  line: string;
  story: string;
  energy: number;
  aloneHours: number;
  fit: FitRule;
  feeDollars: number;
  resident: boolean;
  status: Status;
  arrivedOn: string;
  /** Milliseconds, or null. */
  adoptedAt: number | null;
  wentTo: string;
  photos: Picture[];
  cutout: Picture | null;
  face: (Picture & { share: number }) | null;
  share: Picture | null;
  day: DayPart[];
};
