import { cleanLine, cleanText } from './text';

export type Field = {
  name: string;
  label: string;
  /** Why we ask. No question goes without a reason. */
  why: string;
  type: 'text' | 'email' | 'tel' | 'textarea' | 'choice';
  options?: ReadonlyArray<{ value: string; label: string }>;
  optional?: boolean;
  autoComplete?: string;
  max?: number;
  inputMode?: 'numeric' | 'tel' | 'email';
};
export type Step = { id: string; title: string; fields: Field[] };

/** Why we ask for the phone depends on what somebody signs up for. */
const person = (phoneWhy: string): Field[] => [
  { name: 'name', label: 'Your name', why: 'So we know who to ask for when we call.', type: 'text', autoComplete: 'name', max: 80 },
  { name: 'email', label: 'Email', why: 'Your private link and our answer go here. Nothing else does.', type: 'email', autoComplete: 'email', inputMode: 'email', max: 160 },
  { name: 'phone', label: 'Phone', why: phoneWhy, type: 'tel', autoComplete: 'tel', inputMode: 'tel', max: 30 }
];
const ADDRESS: Field[] = [
  { name: 'street', label: 'Street and number', why: 'It goes on the adoption papers and the microchip.', type: 'text', autoComplete: 'street-address', max: 120 },
  { name: 'city', label: 'City', why: 'Same papers.', type: 'text', autoComplete: 'address-level2', max: 60 },
  { name: 'zip', label: 'ZIP code', why: 'It tells us how far a trip back would be, if you need help.', type: 'text', autoComplete: 'postal-code', inputMode: 'numeric', max: 10 }
];

const HOME: Field = {
  name: 'home',
  label: 'Do you rent or own?',
  why: 'If you rent, we check the pet rules with you first. It saves a sad trip back.',
  type: 'choice',
  options: [
    { value: 'own', label: 'Own' },
    { value: 'rent-ok', label: 'Rent, and pets are allowed' },
    { value: 'rent-ask', label: 'Rent, and I still have to ask' }
  ]
};
const PEOPLE: Field = {
  name: 'people',
  label: 'Who lives with you? Include ages for children.',
  why: 'Some of our animals love kids and some can’t live with them.',
  type: 'text',
  max: 200
};
const PETS: Field = {
  name: 'pets',
  label: 'Which animals live there now?',
  why: 'We plan the first meeting around them. “None” is a fine answer.',
  type: 'text',
  max: 200
};

export const ADOPT_STEPS: Step[] = [
  { id: 'you', title: 'You', fields: person('If the visit has to move on the same day, we call.') },
  { id: 'place', title: 'Your place', fields: [...ADDRESS, HOME] },
  {
    id: 'home',
    title: 'Who’s there',
    fields: [
      PEOPLE,
      PETS,
      {
        name: 'away',
        label: 'How long is nobody home on a normal day?',
        why: 'Each animal has a limit. We compare, and we help you plan.',
        type: 'choice',
        options: [
          { value: 'Up to 3 hours', label: 'Up to 3 hours' },
          { value: '4 to 6 hours', label: '4 to 6 hours' },
          { value: '7 to 9 hours', label: '7 to 9 hours' },
          { value: 'More than 9 hours', label: 'More than 9' }
        ]
      }
    ]
  },
  {
    id: 'why',
    title: 'The 2 of you',
    fields: [
      {
        name: 'reason',
        label: 'Why this animal?',
        why: 'The person who cleans the kennel reads this. Write to them.',
        type: 'textarea',
        max: 1200
      },
      {
        name: 'past',
        label: 'Which animals have you lived with before, and what happened to them?',
        why: 'There is no wrong answer. It tells us what you already know.',
        type: 'textarea',
        max: 1200,
        optional: true
      }
    ]
  }
];

export const FOSTER_FIELDS: Field[] = [
  ...person('When an animal needs a place today, we call.'),
  ...ADDRESS,
  HOME,
  PEOPLE,
  PETS,
  {
    name: 'who',
    label: 'Who could stay with you?',
    why: 'We only call when 1 of these needs a place.',
    type: 'choice',
    options: [
      { value: 'Any dog', label: 'Any dog' },
      { value: 'Small dogs', label: 'Small dogs' },
      { value: 'Cats', label: 'Cats' },
      { value: 'Kittens with a bottle', label: 'Kittens with a bottle' },
      { value: 'Rabbits', label: 'Rabbits' }
    ]
  },
  {
    name: 'howlong',
    label: 'For how long?',
    why: 'Healing takes 2 weeks, kittens take 6, a tired old dog takes a season.',
    type: 'choice',
    options: [
      { value: '2 weeks', label: '2 weeks' },
      { value: '6 weeks', label: '6 weeks' },
      { value: 'As long as it takes', label: 'As long as it takes' }
    ]
  },
  {
    name: 'notes',
    label: 'Anything we should know?',
    why: 'Night shifts, stairs, a parrot. It helps us pick.',
    type: 'textarea',
    optional: true,
    max: 800
  }
];

export const VOLUNTEER_FIELDS: Field[] = [
  ...person('If your shift changes on the same day, we call.'),
  {
    name: 'about',
    label: 'Anything that makes a job harder for you?',
    why: 'Allergies, a bad knee, big dogs. We put you where you’ll have a good time.',
    type: 'text',
    optional: true,
    max: 200
  }
];

export type FormResult = { values: Record<string, string>; problems: Record<string, string> };

export const isEmail = (value: string) =>
  value.length <= 160 && /^[^\s@<>"(),;:\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(value);

/** Cleans and checks 1 form. The browser and the server use the same rules. */
export function readForm(fields: Field[], source: Record<string, unknown>): FormResult {
  const values: Record<string, string> = {};
  const problems: Record<string, string> = {};
  for (const field of fields) {
    const max = field.max ?? 200;
    const value =
      field.type === 'textarea' ? cleanText(source[field.name], max) : cleanLine(source[field.name], max);
    values[field.name] = field.type === 'email' ? value.toLowerCase() : value;
    if (!value) {
      if (!field.optional)
        problems[field.name] = field.type === 'choice' ? 'Pick an answer.' : 'We need an answer here.';
      continue;
    }
    if (field.type === 'email' && !isEmail(value))
      problems[field.name] = 'Check the address. It should look like name@example.com.';
    if (field.type === 'tel' && value.replace(/\D/g, '').length < 10)
      problems[field.name] = 'We need all 10 digits, with the area code.';
    if (field.name === 'zip' && !/^\d{5}(-\d{4})?$/.test(value))
      problems[field.name] = 'A ZIP code has 5 digits.';
    if (field.type === 'choice' && !field.options?.some((option) => option.value === value))
      problems[field.name] = 'Pick an answer from the list.';
  }
  return { values, problems };
}

/** People don't see this field. Programs that fill in every field do. */
export const TRAP = 'website';
