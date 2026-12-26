import { and, asc, desc, eq, gt, ne, or } from 'drizzle-orm';
import { animal, day, need, photo } from '../db/schema';
import type { DayKind, Picture, PublicAnimal } from '../domain/types';
import type { Ctx } from './core';
import { syncSample } from './sample';

/** Reads for public pages. Columns are listed 1 by 1, so a private column
 * that is added later can't slip out. */
const PUBLIC = {
  id: animal.id,
  slug: animal.slug,
  name: animal.name,
  count: animal.count,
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
  fit: animal.fit,
  feeDollars: animal.feeDollars,
  resident: animal.resident,
  status: animal.status,
  arrivedOn: animal.arrivedOn,
  adoptedAt: animal.adoptedAt,
  wentTo: animal.wentTo
};

/** What the floor needs: no story, no day, no big photos. */
export type FloorAnimal = Omit<PublicAnimal, 'story' | 'day' | 'photos' | 'face' | 'share'> & {
  photo: Picture | null;
};

export const DAY_MS = 86_400_000;

async function withParts(
  ctx: Ctx,
  rows: Array<Omit<PublicAnimal, 'photos' | 'cutout' | 'face' | 'share' | 'day' | 'adoptedAt'> & { adoptedAt: Date | null }>,
  withDay: boolean
): Promise<PublicAnimal[]> {
  if (rows.length === 0) return [];
  const only = rows.length === 1 ? rows[0]!.id : null;
  const pictures = await ctx.db
    .select({
      animalId: photo.animalId,
      kind: photo.kind,
      src: photo.src,
      stored: photo.stored,
      alt: photo.alt,
      width: photo.width,
      height: photo.height,
      share: photo.share
    })
    .from(photo)
    .where(only ? eq(photo.animalId, only) : undefined)
    .orderBy(asc(photo.position));
  const days = withDay
    ? await ctx.db
        .select({ animalId: day.animalId, start: day.start, end: day.end, kind: day.kind, label: day.label })
        .from(day)
        .where(only ? eq(day.animalId, only) : undefined)
        .orderBy(asc(day.start))
    : [];
  return rows.map((row) => {
    const mine = pictures.filter((picture) => picture.animalId === row.id);
    const pick = (kind: string) => {
      const found = mine.find((picture) => picture.kind === kind);
      if (!found) return null;
      const { animalId: _a, kind: _k, share, ...rest } = found;
      return { ...rest, share: share / 1000 };
    };
    const face = pick('face');
    const strip = (picture: ReturnType<typeof pick>): Picture | null => {
      if (!picture) return null;
      const { share: _s, ...rest } = picture;
      return rest;
    };
    return {
      ...row,
      adoptedAt: row.adoptedAt?.getTime() ?? null,
      photos: mine
        .filter((picture) => picture.kind === 'photo')
        .map(({ animalId: _a, kind: _k, share: _s, ...rest }) => rest),
      cutout: strip(pick('cutout')),
      face,
      share: strip(pick('share')),
      day: days
        .filter((part) => part.animalId === row.id)
        .map(({ animalId: _a, kind, ...part }) => ({ ...part, kind: kind as DayKind }))
    };
  });
}

export const toFloor = ({ story: _s, day: _d, photos, face: _f, share: _h, ...rest }: PublicAnimal): FloorAnimal => ({
  ...rest,
  photo: photos[0] ?? null
});

/** Everybody who lives here, and for 1 day the empty places of those who left. */
export async function floor(ctx: Ctx): Promise<FloorAnimal[]> {
  await syncSample(ctx);
  const rows = await ctx.db
    .select(PUBLIC)
    .from(animal)
    .where(or(ne(animal.status, 'adopted'), gt(animal.adoptedAt, new Date(ctx.now.getTime() - DAY_MS))))
    .orderBy(asc(animal.resident), desc(animal.createdAt), asc(animal.name));
  return (await withParts(ctx, rows, false)).map(toFloor);
}

export async function animalBySlug(ctx: Ctx, slug: string): Promise<PublicAnimal | null> {
  await syncSample(ctx);
  const rows = await ctx.db.select(PUBLIC).from(animal).where(eq(animal.slug, slug)).limit(1);
  return (await withParts(ctx, rows, true))[0] ?? null;
}

export async function wentHome(ctx: Ctx, limit = 60): Promise<PublicAnimal[]> {
  await syncSample(ctx);
  const rows = await ctx.db
    .select(PUBLIC)
    .from(animal)
    .where(eq(animal.status, 'adopted'))
    .orderBy(desc(animal.adoptedAt))
    .limit(limit);
  return (await withParts(ctx, rows, false)).map((row) => ({ ...row, story: '' }));
}

/** Only who is where, for a page that is already open. */
export async function floorStatus(ctx: Ctx) {
  await syncSample(ctx);
  return ctx.db
    .select({ id: animal.id, status: animal.status, wentTo: animal.wentTo })
    .from(animal)
    .where(or(ne(animal.status, 'adopted'), gt(animal.adoptedAt, new Date(ctx.now.getTime() - DAY_MS))));
}

export async function needs(ctx: Ctx) {
  await syncSample(ctx);
  return ctx.db
    .select({ id: need.id, label: need.label, amount: need.amount })
    .from(need)
    .orderBy(asc(need.position), asc(need.label));
}

export async function sitemapSlugs(ctx: Ctx): Promise<string[]> {
  await syncSample(ctx);
  return (await ctx.db.select({ slug: animal.slug }).from(animal).orderBy(asc(animal.slug))).map((row) => row.slug);
}

/** The Storage key for a photo a page asks for, or null when it isn't public. */
export async function storedPhoto(ctx: Ctx, id: string): Promise<boolean> {
  const rows = await ctx.db
    .select({ id: photo.id })
    .from(photo)
    .where(and(eq(photo.id, id), eq(photo.stored, true)));
  return rows.length === 1;
}

