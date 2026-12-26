import { toCsv } from '~/domain/csv';
import { addDays, ageLabel, clock, localDate, localParts, plural, shortDate, visitSlots } from '~/domain/dates';
import { NO_REASONS } from '~/domain/letters';
import { sampleHelpers, sampleRows, sampleSignups } from '~/domain/sample';
import { STATUS_LABEL, type PublicAnimal, type Status } from '~/domain/types';
import type { AnimalInput, OpInput, OpName, OpOutput, StaffResult } from '~/server/staff';
import { shelter } from '~/shelter.config';
import { demoFosters, demoRequests } from './people';

/** The staff side for /demo. It answers the same calls as the server, from
 * this browser's own storage. Nothing leaves the computer, no email goes out. */

const KEY = 'underfoot.demo.1';
const ME = { userId: 'me', name: 'You', email: 'you@example.com', role: 'owner' as const };

type Note = { id: string; kind: 'staff' | 'medical'; body: string; by: string; at: number };
type Change = { id: string; what: string; from: string; to: string; by: string; at: number };
type Animal = PublicAnimal & { heldFor: string | null; notes: Note[]; changes: Change[]; given: Record<string, { by: string; at: number }> };
type Request = OpOutput<'request.list'>['applications'][number] & { notes: Array<Omit<Note, 'kind'>> };
type State = {
  animals: Animal[];
  requests: Request[];
  fosters: OpOutput<'request.list'>['fosters'];
  shifts: OpOutput<'shift.week'>['shifts'];
  needs: OpOutput<'needs.get'>;
  people: OpOutput<'people.list'>;
};

class Sorry extends Error {
  constructor(message: string, readonly code: 'conflict' | 'missing' | 'invalid' | 'limit' = 'conflict', readonly fields: Record<string, string> = {}) {
    super(message);
  }
}
const id = () => Math.random().toString(36).slice(2, 12);
const hour = 3_600_000;

function fresh(): State {
  const now = new Date();
  const today = localDate(now);
  const animals: Animal[] = sampleRows(now).map(({ photos, day, order: _order, adoptedAt, ...row }) => {
    const pick = (kind: string) => {
      const found = photos.find((photo) => photo.kind === kind);
      return found ? { src: found.src, stored: false, alt: found.alt, width: found.width, height: found.height } : null;
    };
    const face = photos.find((photo) => photo.kind === 'face');
    return {
      ...row,
      adoptedAt: adoptedAt ? adoptedAt * 1000 : null,
      photos: photos.filter((photo) => photo.kind === 'photo').map(({ src, alt, width, height }) => ({ src, stored: false, alt, width, height })),
      cutout: pick('cutout'),
      face: face ? { ...pick('face')!, share: face.share / 1000 } : null,
      share: pick('share'),
      day: day.map(({ start, end, kind, label }) => ({ start, end, kind, label })),
      heldFor: null,
      notes: [],
      changes: [],
      given: {}
    };
  });
  const gravy = animals.find((animal) => animal.slug === 'gravy');
  if (gravy) {
    gravy.notes.push({ id: id(), kind: 'medical', body: 'Carprofen 75 mg, 2 times a day with food. Blood test is due on the 1st.', by: 'Joy', at: now.getTime() - 60 * hour });
    gravy.notes.push({ id: id(), kind: 'staff', body: 'Slips on the lobby tile. Walk him around it.', by: 'Marcus', at: now.getTime() - 200 * hour });
  }
  // The visits sit in real opening hours, the 1st of them today if we're open.
  const slots = visitSlots(new Date(now.getTime() - 12 * hour));
  const requests = demoRequests.flatMap((row): Request[] => {
    const animal = animals.find((item) => item.slug === row.slug);
    if (!animal) return [];
    if (row.status === 'yes') animal.heldFor = row.id;
    return [
      {
        id: row.id, animalId: animal.id, animal: animal.name, animalStatus: animal.status,
        name: row.name, email: row.email, phone: row.phone, street: row.street, city: row.city, zip: row.zip,
        answers: { ...row.answers }, status: row.status, reason: null, answer: row.status === 'yes' ? 'It’s a yes.' : null, answeredBy: row.status === 'yes' ? 'Renee' : null,
        createdAt: now.getTime() - row.hoursAgo * hour, closedAt: null, scrubbedAt: null,
        slot: row.visit === null ? null : (slots[row.visit * 3 + 1] ?? null),
        notes: 'note' in row ? [{ id: id(), body: row.note, by: 'Renee', at: now.getTime() - 20 * hour }] : []
      }
    ];
  });
  const plan = Array.from({ length: shelter.limits.shiftWeeksAhead * 7 }, (_, i) => addDays(today, i)).flatMap((date) =>
    shelter.shifts
      .filter((shift) => shift.days.includes(new Date(`${date}T12:00:00Z`).getUTCDay() as 0))
      .map(({ id: key, days: _days, ...shift }) => ({ id: `${date}-${key}`, date, ...shift, cancelled: false }))
  );
  const helpers = sampleHelpers();
  const signups = sampleSignups(plan);
  return {
    animals,
    requests,
    fosters: demoFosters.map(({ hoursAgo, answers, ...row }) => ({
      ...row, answers: { ...answers } as Record<string, string>, status: 'new' as const, reason: null, answer: null, answeredBy: null,
      createdAt: now.getTime() - hoursAgo * hour, closedAt: null, scrubbedAt: null
    })),
    shifts: plan.map((shift) => ({
      ...shift,
      people: signups
        .filter((row) => row.shiftId === shift.id)
        .map((row) => {
          const helper = helpers.find((item) => item.id === row.volunteerId)!;
          return { id: row.id, shiftId: shift.id, place: row.place, name: helper.name, phone: helper.phone, email: helper.email, about: '' };
        })
    })),
    needs: shelter.needsToday.map((need, i) => ({ id: `n${i}`, ...need })),
    people: {
      members: [
        { ...ME, since: now.getTime() - 900 * 24 * hour },
        { userId: 'renee', name: 'Renee', email: 'renee@example.com', role: 'staff', since: now.getTime() - 700 * 24 * hour },
        { userId: 'theo', name: 'Theo', email: 'theo@example.com', role: 'lead', since: now.getTime() - 300 * 24 * hour }
      ],
      invitations: []
    }
  };
}

let state: State | null = null;
function load(): State {
  if (state) return state;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { day: string; state: State } | null;
    // Dates move on, so a demo from another day starts over.
    if (saved?.day === localDate(new Date())) return (state = saved.state);
  } catch {
    // Start over.
  }
  return (state = fresh());
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ day: localDate(new Date()), state }));
  } catch {
    throw new Sorry('This browser’s storage is full. Start the demo over from the menu.', 'limit');
  }
}
export function resetDemo() {
  state = null;
  localStorage.removeItem(KEY);
}

const animalOf = (s: State, key: string) => {
  const found = s.animals.find((animal) => animal.id === key);
  if (!found) throw new Sorry('That animal doesn’t exist.', 'missing');
  return found;
};
const requestOf = (s: State, key: string) => {
  const found = s.requests.find((row) => row.id === key);
  if (!found) throw new Sorry('That application doesn’t exist.', 'missing');
  return found;
};
const log = (animal: Animal, what: string, from: string, to: string) => animal.changes.unshift({ id: id(), what, from, to, by: ME.name, at: Date.now() });
const publicOf = ({ heldFor: _h, notes: _n, changes: _c, given: _g, ...animal }: Animal): PublicAnimal => animal;
const living = (s: State) => s.animals.filter((animal) => animal.status !== 'adopted' || Date.now() - (animal.adoptedAt ?? 0) < 24 * hour);
const freeSlots = (s: State) => {
  const taken = new Set(s.requests.map((row) => row.slot));
  return visitSlots(new Date()).filter((slot) => !taken.has(slot));
};
const reasonOf = (input: { reason?: string; detail?: string }) => {
  const label = NO_REASONS.find((item) => item.value === input.reason)?.label;
  if (!label) throw new Sorry('Write down why. It stays with staff.', 'invalid', { reason: 'Pick a reason.' });
  const detail = input.detail?.trim();
  if (input.reason === 'other' && !detail) throw new Sorry('Write down why. It stays with staff.', 'invalid', { detail: 'Say what it was.' });
  return detail ? `${label}: ${detail}` : label;
};
function answer(row: Request | State['fosters'][number], input: { yes: boolean; reason?: string; detail?: string; answer: string }) {
  if (row.closedAt) throw new Sorry('Somebody already answered. Nothing was sent.');
  if (!input.answer.trim()) throw new Sorry('The letter is empty.', 'invalid', { answer: 'Write something here.' });
  const reason = input.yes ? null : reasonOf(input);
  Object.assign(row, { status: input.yes ? 'yes' : 'no', reason, answer: input.answer, answeredBy: ME.name, closedAt: input.yes ? null : Date.now() });
  if (!input.yes && 'slot' in row) row.slot = null;
  return { emailed: false };
}

const ops: { [K in OpName]: (s: State, input: OpInput<K>) => OpOutput<K> } = {
  me: () => ({ name: ME.name, email: ME.email, role: ME.role }),
  today: (s) => {
    const { date } = localParts(new Date());
    return {
      date,
      visits: s.requests
        .filter((row) => row.slot?.startsWith(date))
        .map((row) => ({ applicationId: row.id, animalId: row.animalId, animal: row.animal, person: row.name, phone: row.phone, slot: row.slot! }))
        .sort((a, b) => a.slot.localeCompare(b.slot)),
      applications: s.requests
        .filter((row) => row.status === 'new')
        .map((row) => ({ id: row.id, animalId: row.animalId, animal: row.animal, person: row.name, sentAt: row.createdAt }))
        .sort((a, b) => a.sentAt - b.sentAt),
      fosters: s.fosters.filter((row) => row.status === 'new').length,
      medicine: s.animals
        .filter((animal) => ['available', 'hold', 'notready'].includes(animal.status))
        .flatMap((animal) =>
          animal.day
            .filter((part) => part.kind === 'meds')
            .map((part) => ({ animalId: animal.id, animal: animal.name, start: part.start, label: part.label, done: animal.given[`${date}-${part.start}`] ?? null }))
        )
        .sort((a, b) => a.start - b.start || a.animal.localeCompare(b.animal)),
      shifts: s.shifts
        .filter((shift) => shift.date >= date && shift.date < addDays(date, 3) && !shift.cancelled && shift.people.length < shift.needs)
        .map(({ people, what: _what, cancelled: _cancelled, ...shift }) => ({ ...shift, taken: people.length }))
    };
  },
  'animal.list': (s) =>
    living(s).map((animal) => {
      const { story: _s, day: _d, photos, face: _f, share: _h, ...rest } = publicOf(animal);
      return { ...rest, photo: photos[0] ?? null, open: s.requests.filter((row) => row.animalId === animal.id && !row.closedAt).length };
    }),
  'animal.get': (s, input) => {
    const animal = animalOf(s, input.id);
    return {
      animal: publicOf(animal),
      heldFor: animal.heldFor,
      notes: [...animal.notes].map((note) => ({ ...note })).sort((a, b) => b.at - a.at),
      changes: animal.changes,
      waiting: s.requests.filter((row) => row.animalId === animal.id && !row.closedAt).map((row) => ({ id: row.id, name: row.name, status: row.status }))
    };
  },
  'animal.save': (s, input: AnimalInput) => {
    if (!input.name.trim()) throw new Sorry('Every animal needs a name.', 'invalid', { name: 'Every animal needs a name.' });
    const { id: key, alts, ...facts } = input;
    if (key) {
      const animal = animalOf(s, key);
      Object.assign(animal, facts);
      for (const photo of [...animal.photos, ...(animal.cutout ? [animal.cutout] : [])]) if (alts?.[photo.src]) photo.alt = alts[photo.src]!;
      log(animal, 'facts', '', 'edited');
      return { id: animal.id, slug: animal.slug };
    }
    const made = id();
    const animal: Animal = {
      ...facts, id: made, slug: made, count: 1, resident: false, status: 'notready', arrivedOn: localDate(new Date()), adoptedAt: null, wentTo: '',
      photos: [], cutout: null, face: null, share: null, heldFor: null, notes: [], changes: [], given: {}
    };
    log(animal, 'status', '', 'notready');
    s.animals.unshift(animal);
    return { id: made, slug: made };
  },
  'animal.status': (s, input) => {
    const animal = animalOf(s, input.id);
    if (animal.resident && input.to === 'adopted') throw new Sorry(`${animal.name} lives here.`);
    if (animal.status !== input.from) throw new Sorry(`Somebody was quicker: ${animal.name} is now “${STATUS_LABEL[animal.status]}.” Look again before you change it.`);
    if (input.to === 'adopted' && !input.wentTo?.trim()) throw new Sorry('Write 1 line about where they went.', 'invalid', { wentTo: 'Write something here.' });
    log(animal, 'status', input.from, input.to);
    const to: Status = input.to;
    Object.assign(animal, { status: to, heldFor: to === 'hold' ? (input.applicationId ?? null) : null, adoptedAt: to === 'adopted' ? Date.now() : null, wentTo: to === 'adopted' ? input.wentTo!.trim() : '' });
    for (const row of s.requests.filter((item) => item.animalId === animal.id)) {
      row.animalStatus = to;
      if (to === 'adopted') row.slot = null;
      if (to === 'adopted' && row.id === input.applicationId) Object.assign(row, { status: 'home', closedAt: Date.now(), answeredBy: ME.name });
    }
    return { status: to, waiting: s.requests.filter((row) => row.animalId === animal.id && !row.closedAt).length };
  },
  'animal.note': (s, input) => {
    if (!input.body.trim()) throw new Sorry('The note is empty.', 'invalid', { body: 'Write something here.' });
    animalOf(s, input.animalId).notes.unshift({ id: id(), kind: input.kind, body: input.body.trim(), by: ME.name, at: Date.now() });
    return { ok: true };
  },
  'medicine.given': (s, input) => {
    const animal = animalOf(s, input.animalId);
    const key = `${localDate(new Date())}-${input.start}`;
    if (animal.given[key]) throw new Sorry('Somebody already gave this. Don’t give it twice.');
    return (animal.given[key] = { by: ME.name, at: Date.now() });
  },
  // Files go through `demoPhoto` below, because the demo keeps 1 small copy.
  'photo.add': () => {
    throw new Sorry('Use the photo button.');
  },
  'photo.remove': (s, input) => {
    const animal = animalOf(s, input.animalId);
    animal.photos = animal.photos.filter((photo) => photo.src !== input.src);
    if (animal.cutout?.src === input.src) Object.assign(animal, { cutout: null, face: null });
    log(animal, 'photo', 'photo', '');
    return { ok: true };
  },
  'needs.get': (s) => s.needs,
  'needs.save': (s, input) => {
    s.needs = input.needs.filter((need) => need.label.trim()).map((need) => ({ id: id(), label: need.label.trim(), amount: need.amount.trim() }));
    return { ok: true };
  },
  'request.list': (s) => ({ deleted: 0, applications: s.requests.map(({ notes: _notes, ...row }) => row), fosters: s.fosters }),
  'request.animal': (s, input) => {
    const animal = animalOf(s, input.animalId);
    return { animal: publicOf(animal), heldFor: animal.heldFor, applications: s.requests.filter((row) => row.animalId === animal.id) };
  },
  'request.note': (s, input) => {
    const row = requestOf(s, input.applicationId);
    if (!input.body.trim()) throw new Sorry('The note is empty.', 'invalid', { body: 'Write something here.' });
    row.notes.push({ id: id(), body: input.body.trim(), by: ME.name, at: Date.now() });
    if (row.status === 'new') row.status = 'reading';
    return { ok: true };
  },
  slots: (s) => freeSlots(s),
  'request.visit': (s, input) => {
    const row = requestOf(s, input.applicationId);
    if (input.slot && !freeSlots(s).includes(input.slot)) throw new Sorry('Somebody just took that time. Pick another.');
    row.slot = input.slot || null;
    return { emailed: false, slot: row.slot };
  },
  'request.answer': (s, input) => answer(requestOf(s, input.applicationId), input),
  'foster.answer': (s, input) => {
    const row = s.fosters.find((item) => item.id === input.id);
    if (!row) throw new Sorry('That offer doesn’t exist.', 'missing');
    return answer(row, input);
  },
  'shift.week': (s, input) => {
    const today = localDate(new Date());
    const from = input.from || today;
    return { from, today, shifts: s.shifts.filter((shift) => shift.date >= from && shift.date < addDays(from, 7)) };
  },
  'shift.set': (s, input) => {
    const shift = s.shifts.find((item) => item.id === input.id);
    if (!shift) throw new Sorry('That shift doesn’t exist.', 'missing');
    const places = Math.min(20, Math.max(1, input.places ?? shift.places));
    if (places < Math.max(0, ...shift.people.map((row) => row.place))) throw new Sorry(`${plural(shift.people.length, 'person is', 'people are')} on this shift already.`);
    Object.assign(shift, { places, needs: Math.min(shift.needs, places), cancelled: input.cancelled ?? shift.cancelled });
    return { emailed: 0, people: shift.people.length };
  },
  'shift.remove': (s, input) => {
    for (const shift of s.shifts) shift.people = shift.people.filter((row) => row.id !== input.signupId);
    return { ok: true };
  },
  'people.list': (s) => s.people,
  'people.invite': (s, input) => {
    if (!/.+@.+\..+/.test(input.email)) throw new Sorry('Check the email address.', 'invalid', { email: 'It should look like name@example.com.' });
    s.people.invitations.unshift({ id: id(), email: input.email, role: input.role, expiresAt: Date.now() + shelter.limits.inviteDays * 24 * hour });
    return { emailed: false, link: `${window.location.origin}/join/this-is-only-a-demo` };
  },
  'people.uninvite': (s, input) => {
    s.people.invitations = s.people.invitations.filter((row) => row.id !== input.id);
    return { ok: true };
  },
  'people.role': (s, input) => {
    keepOwner(s, input.userId, input.role === 'owner');
    const member = s.people.members.find((row) => row.userId === input.userId);
    if (member) member.role = input.role;
    return { ok: true };
  },
  'people.remove': (s, input) => {
    keepOwner(s, input.userId, false);
    s.people.members = s.people.members.filter((row) => row.userId !== input.userId);
    return { ok: true };
  },
  'export.animals': (s) => {
    const today = localDate(new Date());
    return { file: `animals-${today}.csv`, csv: toCsv(s.animals.map((row) => ({ Name: row.name, Species: row.species, Breed: row.breed, Age: ageLabel(row.bornOn, today), Status: STATUS_LABEL[row.status], Arrived: row.arrivedOn, 'Went to': row.wentTo }))) };
  },
  'export.requests': (s) => ({
    file: `applications-${localDate(new Date())}.csv`,
    csv: toCsv(s.requests.map((row) => ({ Animal: row.animal, Status: row.status, Name: row.name, Email: row.email, Phone: row.phone, Visit: row.slot ? `${shortDate(row.slot)}, ${clock(row.slot.slice(11))}` : '', Reason: row.reason })))
  }),
  'export.shifts': (s) => ({
    file: `shifts-${localDate(new Date())}.csv`,
    csv: toCsv(s.shifts.flatMap((shift) => shift.people.map((row) => ({ Date: shift.date, From: clock(shift.start), To: clock(shift.end), Shift: shift.name, Name: row.name, Phone: row.phone }))))
  })
};

function keepOwner(s: State, userId: string, stays: boolean) {
  const owners = s.people.members.filter((row) => row.role === 'owner');
  if (!stays && owners.length === 1 && owners[0]!.userId === userId) throw new Sorry('There has to be at least 1 owner. Make somebody else an owner first.');
}

function run<T>(work: (s: State) => T): StaffResult<T> {
  const before = JSON.stringify(load());
  try {
    const data = structuredClone(work(load()));
    save();
    return { ok: true, data };
  } catch (error) {
    state = JSON.parse(before) as State;
    if (error instanceof Sorry) return { ok: false, code: error.code, message: error.message, fields: error.fields };
    return { ok: false, code: 'error', message: 'The demo tripped. Start it over from the menu.', fields: {} };
  }
}

export async function callDemo<K extends OpName>(op: K, input: OpInput<K>): Promise<StaffResult<OpOutput<K>>> {
  return run((s) => ops[op](s, input));
}

export async function demoPhoto(input: { animalId: string; kind: 'photo' | 'cutout' | 'share'; alt: string; width: number; height: number; small: Blob }): Promise<StaffResult<{ src: string }>> {
  const src = await new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = fail;
    reader.readAsDataURL(input.small);
  });
  return run((s) => {
    const animal = animalOf(s, input.animalId);
    const picture = { src, stored: false, alt: input.alt || animal.name, width: input.width, height: input.height };
    if (input.kind === 'photo') {
      if (animal.photos.length >= shelter.limits.photosPerAnimal) throw new Sorry(`${shelter.limits.photosPerAnimal} photos is the most. Take 1 out first.`, 'limit');
      animal.photos.push(picture);
    } else if (input.kind === 'cutout') Object.assign(animal, { cutout: picture, face: null });
    if (input.kind !== 'share') log(animal, 'photo', '', input.kind);
    return { src };
  });
}
