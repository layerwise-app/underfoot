/**
 * Everything about the shelter that isn't an animal lives here.
 * Change a value, save, and the whole site follows.
 */

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 is Sunday

export type ShelterConfig = {
  name: string;
  tagline: string;
  description: string;
  /** The first owner. This address signs up at /sign-up and confirms by code. */
  ownerEmail: string;
  contact: {
    phone: string;
    email: string;
    street: string;
    city: string;
    state: string;
    zip: string;
    directions: string[];
  };
  timeZone: string;
  /** Opening hours in 24-hour time. A day that is missing is closed. */
  hours: Partial<Record<Weekday, { open: string; close: string }>>;
  /** Days with no visits, as YYYY-MM-DD. */
  closedDates: string[];
  visits: { minutes: number; daysAhead: number; noticeHours: number };
  /** The shelter's own donation page. Only https addresses are linked. */
  donationUrl: string;
  colors: Record<
    'wall' | 'wallDeep' | 'paper' | 'ink' | 'soft' | 'poppy' | 'poppyDeep',
    string
  >;
  fonts: { names: string; text: string };
  parts: {
    foster: boolean;
    volunteer: boolean;
    wentHome: boolean;
    donations: boolean;
    demo: boolean;
    /** The sample animals in /sample. Turn off when you add your own. */
    sampleShelter: boolean;
  };
  limits: {
    emailsPerDay: number;
    photoBytes: number;
    photosPerAnimal: number;
    /** Tries per visitor and hour, for each public form. */
    formsPerHour: number;
    signInsPerHour: number;
    inviteDays: number;
    /** Personal details are deleted this many days after an answer. */
    deleteDetailsAfterDays: number;
    shiftWeeksAhead: number;
  };
  /** The weekly volunteer plan. Shifts are created from this by themselves. */
  shifts: Array<{
    id: string;
    name: string;
    what: string;
    days: Weekday[];
    start: string;
    end: string;
    places: number;
    /** Fewer people than this shows up in the staff list for today. */
    needs: number;
  }>;
  needsToday: Array<{ label: string; amount: string }>;
  adopting: {
    fees: Array<{ who: string; fee: string; note: string }>;
    included: string[];
    notIncluded: string[];
  };
  staff: Array<{
    name: string;
    job: string;
    line: string;
    photo: string;
    ratio: number;
    alt: string;
    photoBy: string;
  }>;
};

export const shelter: ShelterConfig = {
  name: 'Underfoot',
  tagline: 'A small animal shelter in an old feed store in Tulsa',
  description:
    '34 animals in an old feed store in Tulsa, Oklahoma. Meet them at their real size, see what a day with each of them is like, and ask to adopt, foster, or volunteer.',
  ownerEmail: 'owner@underfoot.example',
  contact: {
    phone: '(918) 555-0134',
    email: 'hello@underfoot.example',
    street: '2218 E Admiral Blvd',
    city: 'Tulsa',
    state: 'OK',
    zip: '74110',
    directions: [
      'Look for the red building that still says FEED. We kept the sign.',
      'Park along the fence, not in front of the big door. The goat uses the big door.',
      'Bus 100 stops 2 blocks west, at Admiral and Lewis.',
      'The front door is wide and has no step. The bathroom is accessible.'
    ]
  },
  timeZone: 'America/Chicago',
  hours: {
    0: { open: '12:00', close: '16:00' },
    2: { open: '11:00', close: '18:00' },
    3: { open: '11:00', close: '18:00' },
    4: { open: '11:00', close: '19:00' },
    5: { open: '11:00', close: '18:00' },
    6: { open: '10:00', close: '16:00' }
  },
  closedDates: ['2026-12-25', '2027-01-01', '2027-11-25', '2027-12-25'],
  visits: { minutes: 30, daysAhead: 21, noticeHours: 3 },
  donationUrl: 'https://example.org/underfoot-donate',
  colors: {
    wall: '#8fcdf2',
    wallDeep: '#5fb2e4',
    paper: '#fbf7ee',
    ink: '#141210',
    soft: '#55504a',
    poppy: '#d6301a',
    poppyDeep: '#ab2110'
  },
  fonts: {
    names: "'Bagel Fat One', 'Arial Black', sans-serif",
    text: "'Wix Madefor Text Variable', Verdana, sans-serif"
  },
  parts: {
    foster: true,
    volunteer: true,
    wentHome: true,
    donations: true,
    demo: true,
    sampleShelter: true
  },
  limits: {
    emailsPerDay: 100,
    photoBytes: 10 * 1024 * 1024,
    photosPerAnimal: 4,
    formsPerHour: 6,
    signInsPerHour: 20,
    inviteDays: 7,
    deleteDetailsAfterDays: 90,
    shiftWeeksAhead: 4
  },
  shifts: [
    {
      id: 'morning',
      name: 'Kennels, morning',
      what: 'Clean 18 kennels, fill 18 bowls. Wear shoes you don’t love.',
      days: [0, 1, 2, 3, 4, 5, 6],
      start: '07:00',
      end: '09:30',
      places: 4,
      needs: 3
    },
    {
      id: 'walks',
      name: 'Dog walks',
      what: '3 dogs, 1 after the other. We match you by arm strength.',
      days: [1, 2, 3, 4, 5, 6],
      start: '10:00',
      end: '12:00',
      places: 3,
      needs: 2
    },
    {
      id: 'cats',
      name: 'Cat room',
      what: 'Scoop, brush, sit still. The sitting still is the work.',
      days: [0, 2, 4, 6],
      start: '13:00',
      end: '15:00',
      places: 2,
      needs: 1
    },
    {
      id: 'evening',
      name: 'Kennels, evening',
      what: 'Dinner, medicine with staff, lights out by 8 PM.',
      days: [0, 1, 2, 3, 4, 5, 6],
      start: '17:30',
      end: '19:30',
      places: 3,
      needs: 2
    }
  ],
  needsToday: [
    { label: 'Kitten food, wet or dry', amount: '12 bags' },
    { label: 'Bath towels, old is fine', amount: '30' },
    { label: 'Saltines, for the goat', amount: '4 boxes' },
    { label: 'Bleach, plain', amount: '6 bottles' },
    { label: 'Large dog crate', amount: '1' }
  ],
  adopting: {
    fees: [
      { who: 'Puppies, up to 1 year', fee: '$225 to $250', note: 'They come with 3 rounds of shots, and those cost us $180.' },
      { who: 'Dogs, 1 to 8 years', fee: '$75 to $200', note: 'Dogs who have waited over 60 days cost less.' },
      { who: 'Dogs, 9 years and up', fee: '$60 to $75', note: 'Includes a blood test, so you know what you’re getting into.' },
      { who: 'Kittens and cats', fee: '$50 to $125', note: 'A pair who live together is 1 fee.' },
      { who: 'Cats, 12 years and up', fee: '$0', note: 'You’re doing us a favor.' },
      { who: 'Rabbits', fee: '$40', note: 'Neutered. Bring a hard carrier, not a box.' }
    ],
    included: [
      'Spay or neuter surgery',
      'Shots up to the day you leave, with the paperwork',
      'A microchip, registered to you',
      'Flea and worm treatment',
      '14 days of vet care at our vet for anything we missed',
      'The number of the person who cleaned the kennel'
    ],
    notIncluded: [
      'Food: $25 to $90 a month, by size',
      'A city license: $10 a year in Tulsa',
      'The first checkup at your own vet: about $65',
      'Whatever gets chewed'
    ]
  },
  staff: [
    {
      name: 'Walt',
      job: 'Runs the place, after the goat',
      line: 'Bought a feed store in 2020 to sell feed. It went another way.',
      photo: '/staff/walt.webp',
      ratio: 0.7267,
      alt: 'Walt, a man with white hair and a denim shirt, stands in a yard with 1 hand on a small goat.',
      photoBy: 'Joe Mabel'
    },
    {
      name: 'Renee',
      job: 'Adoptions, and the phone',
      line: 'Reads every application the day it comes in. Answers within 3 days.',
      photo: '/staff/renee.webp',
      ratio: 1.1164,
      alt: 'Renee, a woman with gray hair, reads on an old trunk next to a small shaggy dog while a horse looks on.',
      photoBy: 'dregsplod'
    },
    {
      name: 'Marcus',
      job: 'Dogs',
      line: 'Knows which dogs like men in hats. Owns 9 hats, for testing.',
      photo: '/staff/marcus.webp',
      ratio: 1.2692,
      alt: 'Marcus, a man in a cap and a blue hoodie, laughs and holds the head of a big happy dog.',
      photoBy: 'Mary Lewandowski'
    },
    {
      name: 'Joy',
      job: 'Vet tech, medicine, bad news and good news',
      line: 'Can get a pill into anything. Please don’t ask how with the goat.',
      photo: '/staff/joy.webp',
      ratio: 0.8417,
      alt: 'Joy, a woman in a cap and a blue T-shirt, holds a black lamb while a visitor pets it.',
      photoBy: 'Stamford Museum & Nature Center'
    },
    {
      name: 'Theo',
      job: 'Cats, rabbits, volunteers',
      line: 'Was once held in place by Marge for 9 minutes. Speaks of it often.',
      photo: '/staff/theo.webp',
      ratio: 0.7525,
      alt: 'Theo, a man in a green work shirt, kneels in the grass with both arms around a yellow Labrador.',
      photoBy: 'Benedikt Spether'
    }
  ]
};
