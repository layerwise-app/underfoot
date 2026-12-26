/** Made-up people for the demo. None of them exist. */
const says = (home: string, people: string, pets: string, away: string, reason: string, past = '') => ({ home, people, pets, away, reason, ...(past ? { past } : {}) });

export const demoRequests = [
  {
    id: 'a1', slug: 'gravy', hoursAgo: 5, visit: 0, status: 'new',
    name: 'Ruth Okafor', email: 'ruth@example.com', phone: '(918) 555-0171', street: '1419 S Quaker Ave', city: 'Tulsa', zip: '74120',
    answers: says('own', 'Just me. I’m 67.', 'None', 'Up to 3 hours', 'My knees and his hips sound about the same age. I read in the afternoons and I’d like somebody to lean on the chair while I do it.', '2 Labradors, Duke and Pearl. Both got old in my kitchen.')
  },
  {
    id: 'a2', slug: 'gravy', hoursAgo: 30, visit: 2, status: 'reading',
    name: 'Mike and Dee Larsen', email: 'larsens@example.com', phone: '(918) 555-0112', street: '88 Willow Bend Rd', city: 'Broken Arrow', zip: '74011',
    answers: says('own', '2 adults, kids 4 and 6', '1 beagle, 5 years', '7 to 9 hours', 'The kids want a dog who holds still. We have a big yard and a lot of noise.', 'The beagle, and cats when we were kids.'),
    note: 'Lovely on the phone. 8 hours alone is too long for his pills, unless the neighbor really comes at noon.'
  },
  {
    id: 'a3', slug: 'gravy', hoursAgo: 52, visit: null, status: 'new',
    name: 'Terrence Hill', email: 'terrence@example.com', phone: '(539) 555-0148', street: '600 S Main St, Apt 4C', city: 'Tulsa', zip: '74119',
    answers: says('rent-ask', '2 adults', 'None', '4 to 6 hours', 'I work nights from home. He can sleep under the desk all day, and somebody should.')
  },
  {
    id: 'a4', slug: 'moses', hoursAgo: 20, visit: 1, status: 'new',
    name: 'Carol Whitehorse', email: 'carol@example.com', phone: '(918) 555-0190', street: '20410 County Road 9', city: 'Skiatook', zip: '74070',
    answers: says('own', 'My wife and I. Kids are 31 and 34.', '9 goats', 'Up to 3 hours', 'We’ve had dogs his size for 20 years. I know what 118 pounds is, and I know he isn’t a hugger.', '3 livestock dogs. The last one died in March, at 12.')
  },
  {
    id: 'a5', slug: 'cheddar-and-smoke', hoursAgo: 2, visit: null, status: 'new',
    name: 'Priya Raman', email: 'priya@example.com', phone: '(918) 555-0156', street: '3107 E 5th Pl', city: 'Tulsa', zip: '74104',
    answers: says('rent-ok', '2 adults', 'None', '7 to 9 hours', 'Both. Obviously both. Who asks for 1?')
  },
  {
    id: 'a6', slug: 'static', hoursAgo: 75, visit: null, status: 'yes',
    name: 'Joel Amundsen', email: 'joel@example.com', phone: '(918) 555-0103', street: '7 Ridge Rd', city: 'Sand Springs', zip: '74063',
    answers: says('own', '2 adults, 1 teenager, 15', 'None', '4 to 6 hours', 'I run 5 miles before work and I’m tired of doing it alone.')
  }
] as const;

export const demoFosters = [
  {
    id: 'f1', hoursAgo: 8,
    name: 'Sandra Voss', email: 'sandra@example.com', phone: '(918) 555-0127', street: '512 W Easton St', city: 'Tulsa', zip: '74127',
    answers: { home: 'own', people: 'Me and my mother, 81', pets: 'None', who: 'Kittens with a bottle', howlong: '6 weeks', notes: 'I’m up at 3 AM anyway.' }
  }
];
