import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex
} from 'drizzle-orm/sqlite-core';
import type { FitRule, Role, Status, Species } from '../domain/types';

// Better Auth tables. After adding an auth plugin, run
// `pnpm run auth:generate --yes`, copy only its new tables and columns from the
// generated `auth-schema.ts` into this section, then delete that file.

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' })
    .notNull()
    .default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  role: text('role'),
  banned: integer('banned', { mode: 'boolean' }).default(false),
  banReason: text('ban_reason'),
  banExpires: integer('ban_expires', { mode: 'timestamp' })
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  impersonatedBy: text('impersonated_by')
});

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', {
    mode: 'timestamp'
  }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', {
    mode: 'timestamp'
  }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
});

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(
    () => new Date()
  ),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(
    () => new Date()
  )
});

// Shelter tables. Dates that belong to the shelter's own day (visits, shifts)
// are local text such as `2026-05-14T11:30`; moments are timestamps.

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const moment = (name: string) => integer(name, { mode: 'timestamp' });

export const animal = sqliteTable(
  'animal',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    /** How many animals share this record: a pair who stay together is 2. */
    count: integer('count').notNull().default(1),
    species: text('species').$type<Species>().notNull(),
    breed: text('breed').notNull(),
    sex: text('sex').notNull().default(''),
    bornOn: text('born_on').notNull(),
    weight: text('weight').notNull().default(''),
    shoulderIn: integer('shoulder_in').notNull().default(0),
    /** Real height of the cutout, floor to the top of the picture, in cm. */
    standsCm: integer('stands_cm').notNull().default(0),
    faces: text('faces').notNull().default('right'),
    line: text('line').notNull().default(''),
    story: text('story').notNull().default(''),
    energy: integer('energy').notNull().default(2),
    aloneHours: integer('alone_hours').notNull().default(6),
    fit: text('fit', { mode: 'json' }).$type<FitRule>().notNull(),
    feeDollars: integer('fee_dollars').notNull().default(0),
    /** Lives here and isn't up for adoption. */
    resident: integer('resident', { mode: 'boolean' }).notNull().default(false),
    status: text('status').$type<Status>().notNull().default('notready'),
    /** What the animal is on hold for: an application's id. */
    heldFor: text('held_for'),
    arrivedOn: text('arrived_on').notNull(),
    adoptedAt: moment('adopted_at'),
    wentTo: text('went_to').notNull().default(''),
    /** `sample` rows follow the files in /sample until staff edits them. */
    source: text('source').notNull().default('staff'),
    createdAt: moment('created_at').notNull(),
    updatedAt: moment('updated_at').notNull()
  },
  (table) => [index('animal_status_idx').on(table.status)]
);

export const photo = sqliteTable(
  'photo',
  {
    id: id(),
    animalId: text('animal_id')
      .notNull()
      .references(() => animal.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<'photo' | 'cutout' | 'face' | 'share'>().notNull(),
    /** A path in public/ for sample photos, or a Storage key prefix. */
    src: text('src').notNull(),
    stored: integer('stored', { mode: 'boolean' }).notNull().default(false),
    alt: text('alt').notNull().default(''),
    width: integer('width').notNull().default(0),
    height: integer('height').notNull().default(0),
    /** Face pictures: face height as thousandths of the cutout's height. */
    share: integer('share').notNull().default(0),
    position: integer('position').notNull().default(0)
  },
  (table) => [index('photo_animal_idx').on(table.animalId, table.position)]
);

export const day = sqliteTable(
  'day',
  {
    id: id(),
    animalId: text('animal_id')
      .notNull()
      .references(() => animal.id, { onDelete: 'cascade' }),
    /** Minutes after midnight. */
    start: integer('start').notNull(),
    end: integer('end').notNull(),
    kind: text('kind').notNull(),
    label: text('label').notNull()
  },
  (table) => [index('day_animal_idx').on(table.animalId, table.start)]
);

/** Private notes. Medical notes and staff notes never leave the staff side. */
export const note = sqliteTable(
  'note',
  {
    id: id(),
    animalId: text('animal_id').references(() => animal.id, {
      onDelete: 'cascade'
    }),
    applicationId: text('application_id'),
    kind: text('kind').$type<'staff' | 'medical'>().notNull(),
    body: text('body').notNull(),
    by: text('by').notNull(),
    at: moment('at').notNull()
  },
  (table) => [
    index('note_animal_idx').on(table.animalId),
    index('note_application_idx').on(table.applicationId)
  ]
);

export const application = sqliteTable(
  'application',
  {
    id: id(),
    token: text('token').notNull().unique(),
    animalId: text('animal_id')
      .notNull()
      .references(() => animal.id, { onDelete: 'cascade' }),
    /** The email in lowercase while the request is open, so 1 person has 1
     * open request for each animal. Empty (null) once it is closed. */
    openKey: text('open_key'),
    name: text('name'),
    email: text('email'),
    phone: text('phone'),
    street: text('street'),
    city: text('city'),
    zip: text('zip'),
    answers: text('answers', { mode: 'json' }).$type<Record<string, string>>(),
    status: text('status')
      .$type<'new' | 'reading' | 'yes' | 'no' | 'withdrawn' | 'home'>()
      .notNull()
      .default('new'),
    /** Why it was a no. For staff only. */
    reason: text('reason'),
    /** What the person was told. */
    answer: text('answer'),
    answeredBy: text('answered_by'),
    createdAt: moment('created_at').notNull(),
    updatedAt: moment('updated_at').notNull(),
    closedAt: moment('closed_at'),
    scrubbedAt: moment('scrubbed_at')
  },
  (table) => [
    uniqueIndex('application_open_idx').on(table.animalId, table.openKey),
    index('application_status_idx').on(table.status, table.closedAt)
  ]
);

export const foster = sqliteTable(
  'foster',
  {
    id: id(),
    token: text('token').notNull().unique(),
    openKey: text('open_key').unique(),
    name: text('name'),
    email: text('email'),
    phone: text('phone'),
    street: text('street'),
    city: text('city'),
    zip: text('zip'),
    answers: text('answers', { mode: 'json' }).$type<Record<string, string>>(),
    status: text('status')
      .$type<'new' | 'reading' | 'yes' | 'no' | 'withdrawn'>()
      .notNull()
      .default('new'),
    reason: text('reason'),
    answer: text('answer'),
    answeredBy: text('answered_by'),
    createdAt: moment('created_at').notNull(),
    updatedAt: moment('updated_at').notNull(),
    closedAt: moment('closed_at'),
    scrubbedAt: moment('scrubbed_at')
  },
  (table) => [index('foster_status_idx').on(table.status)]
);

export const volunteer = sqliteTable('volunteer', {
  id: id(),
  token: text('token').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  about: text('about').notNull().default(''),
  /** Off after a click on the stop link in an email about shifts. */
  emails: integer('emails', { mode: 'boolean' }).notNull().default(true),
  createdAt: moment('created_at').notNull()
});

export const shift = sqliteTable(
  'shift',
  {
    /** `<date>-<plan id>`, so the plan can fill itself twice without doubles. */
    id: text('id').primaryKey(),
    date: text('date').notNull(),
    name: text('name').notNull(),
    what: text('what').notNull(),
    start: text('start').notNull(),
    end: text('end').notNull(),
    places: integer('places').notNull(),
    needs: integer('needs').notNull(),
    cancelled: integer('cancelled', { mode: 'boolean' }).notNull().default(false)
  },
  (table) => [index('shift_date_idx').on(table.date)]
);

export const signup = sqliteTable(
  'signup',
  {
    id: id(),
    shiftId: text('shift_id')
      .notNull()
      .references(() => shift.id, { onDelete: 'cascade' }),
    volunteerId: text('volunteer_id')
      .notNull()
      .references(() => volunteer.id, { onDelete: 'cascade' }),
    /** 1 to `places`. Unique, so a place can't be given out twice. */
    place: integer('place').notNull(),
    createdAt: moment('created_at').notNull()
  },
  (table) => [
    uniqueIndex('signup_place_idx').on(table.shiftId, table.place),
    uniqueIndex('signup_person_idx').on(table.shiftId, table.volunteerId)
  ]
);

export const visit = sqliteTable(
  'visit',
  {
    id: id(),
    applicationId: text('application_id')
      .notNull()
      .unique()
      .references(() => application.id, { onDelete: 'cascade' }),
    /** Local time, `2026-05-14T11:30`. Unique: 1 visit at a time. */
    slot: text('slot').notNull().unique(),
    createdAt: moment('created_at').notNull()
  },
  () => []
);

export const staffMember = sqliteTable('staff_member', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  role: text('role').$type<Role>().notNull(),
  createdAt: moment('created_at').notNull(),
  removedAt: moment('removed_at')
});

export const invitation = sqliteTable('invitation', {
  id: id(),
  email: text('email').notNull(),
  role: text('role').$type<Role>().notNull(),
  /** SHA-256 of the token in the link. */
  tokenHash: text('token_hash').notNull().unique(),
  invitedBy: text('invited_by').notNull(),
  expiresAt: moment('expires_at').notNull(),
  usedAt: moment('used_at'),
  createdAt: moment('created_at').notNull()
});

/** Who changed what, and when. */
export const change = sqliteTable(
  'change',
  {
    id: id(),
    animalId: text('animal_id').references(() => animal.id, {
      onDelete: 'cascade'
    }),
    what: text('what').notNull(),
    from: text('from').notNull().default(''),
    to: text('to').notNull().default(''),
    by: text('by').notNull(),
    at: moment('at').notNull()
  },
  (table) => [index('change_animal_idx').on(table.animalId, table.at)]
);

export const need = sqliteTable('need', {
  id: id(),
  label: text('label').notNull(),
  amount: text('amount').notNull().default(''),
  position: integer('position').notNull().default(0)
});

/** Emails sent on each day, counted before they go out. */
export const emailDay = sqliteTable('email_day', {
  day: text('day').primaryKey(),
  count: integer('count').notNull()
});

/** Tries per form and hour. `key` is a salted hash, never an IP address. */
export const attempt = sqliteTable(
  'attempt',
  {
    key: text('key').notNull(),
    hour: integer('hour').notNull(),
    count: integer('count').notNull()
  },
  (table) => [
    primaryKey({ columns: [table.key, table.hour] }),
    index('attempt_hour_idx').on(table.hour)
  ]
);

/** Small facts about this database, such as which sample files it holds. */
export const meta = sqliteTable('meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull()
});
