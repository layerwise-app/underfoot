import { sql } from 'drizzle-orm';
import { shelter } from '../shelter.config';
import { animalFiles, homeFiles, photoFiles, sampleHelpers, sampleRows } from '../domain/sample';
import { getMeta, newToken, seconds, setMeta, sha256, type Ctx } from './core';

let done = '';

/** Keeps the sample animals in step with the files in /sample. Animals that
 * staff has edited are left alone. Runs once for each server start. */
export async function syncSample(ctx: Ctx): Promise<void> {
  const on = shelter.parts.sampleShelter;
  const print = on
    ? await sha256(JSON.stringify([animalFiles, homeFiles, photoFiles, shelter.needsToday, 3]))
    : 'off';
  if (done === print) return;
  if ((await getMeta(ctx, 'sample')) === print) {
    done = print;
    return;
  }
  const { db } = ctx;
  if (!on) {
    await db.run(sql`DELETE FROM animal WHERE source = 'sample'`);
    await db.run(sql`DELETE FROM volunteer WHERE id LIKE 'sample-helper-%'`);
    await setMeta(ctx, 'sample', print);
    done = print;
    return;
  }
  const rows = sampleRows(ctx.now);
  const at = seconds(ctx.now);
  const json = JSON.stringify(rows.map(({ photos: _p, day: _d, ...row }) => row));
  // 1 statement for each table, whatever the number of animals.
  await db.batch([
    db.run(sql`DELETE FROM animal WHERE source = 'sample' AND id NOT IN (SELECT value ->> 'id' FROM json_each(${json}))`),
    db.run(sql`INSERT INTO animal (id, slug, name, count, species, breed, sex, born_on, weight, shoulder_in, stands_cm, faces, line, story, energy, alone_hours, fit, fee_dollars, resident, status, arrived_on, adopted_at, went_to, source, created_at, updated_at)
      SELECT v ->> 'id', v ->> 'slug', v ->> 'name', v ->> 'count', v ->> 'species', v ->> 'breed', v ->> 'sex', v ->> 'bornOn', v ->> 'weight', v ->> 'shoulderIn', v ->> 'standsCm', v ->> 'faces', v ->> 'line', v ->> 'story', v ->> 'energy', v ->> 'aloneHours', v -> 'fit', v ->> 'feeDollars', v ->> 'resident', v ->> 'status', v ->> 'arrivedOn', v ->> 'adoptedAt', v ->> 'wentTo', 'sample', ${at} - (v ->> 'order'), ${at}
      FROM (SELECT value AS v FROM json_each(${json})) WHERE true
      ON CONFLICT (slug) DO UPDATE SET name = excluded.name, count = excluded.count, species = excluded.species, breed = excluded.breed, sex = excluded.sex, born_on = excluded.born_on, weight = excluded.weight, shoulder_in = excluded.shoulder_in, stands_cm = excluded.stands_cm, faces = excluded.faces, line = excluded.line, story = excluded.story, energy = excluded.energy, alone_hours = excluded.alone_hours, fit = excluded.fit, fee_dollars = excluded.fee_dollars, resident = excluded.resident, status = excluded.status, arrived_on = excluded.arrived_on, adopted_at = excluded.adopted_at, went_to = excluded.went_to, created_at = excluded.created_at, updated_at = excluded.updated_at
      WHERE animal.source = 'sample'`),
    db.run(sql`DELETE FROM photo WHERE animal_id IN (SELECT id FROM animal WHERE source = 'sample')`),
    db.run(sql`INSERT INTO photo (id, animal_id, kind, src, stored, alt, width, height, share, position)
      SELECT v ->> 'id', v ->> 'animalId', v ->> 'kind', v ->> 'src', 0, v ->> 'alt', v ->> 'width', v ->> 'height', v ->> 'share', v ->> 'position'
      FROM (SELECT value AS v FROM json_each(${JSON.stringify(rows.flatMap((row) => row.photos))}))
      WHERE v ->> 'animalId' IN (SELECT id FROM animal WHERE source = 'sample')`),
    db.run(sql`DELETE FROM day WHERE animal_id IN (SELECT id FROM animal WHERE source = 'sample')`),
    db.run(sql`INSERT INTO day (id, animal_id, start, "end", kind, label)
      SELECT v ->> 'id', v ->> 'animalId', v ->> 'start', v ->> 'end', v ->> 'kind', v ->> 'label'
      FROM (SELECT value AS v FROM json_each(${JSON.stringify(rows.flatMap((row) => row.day))}))
      WHERE v ->> 'animalId' IN (SELECT id FROM animal WHERE source = 'sample')`),
    db.run(sql`INSERT INTO need (id, label, amount, position)
      SELECT 'need-' || key, value ->> 'label', value ->> 'amount', key FROM json_each(${JSON.stringify(shelter.needsToday)})
      WHERE NOT EXISTS (SELECT 1 FROM need) AND NOT EXISTS (SELECT 1 FROM meta WHERE key = 'needs')`),
    db.run(sql`INSERT OR IGNORE INTO meta (key, value) VALUES ('needs', 'filled')`),
    db.run(sql`INSERT OR IGNORE INTO volunteer (id, token, email, name, phone, about, emails, created_at)
      SELECT value ->> 'id', value ->> 'token', value ->> 'email', value ->> 'name', value ->> 'phone', '', 0, ${at}
      FROM json_each(${JSON.stringify(sampleHelpers().map((helper) => ({ ...helper, token: newToken() })))})`),
    db.run(sql`INSERT INTO meta (key, value) VALUES ('sample', ${print}) ON CONFLICT (key) DO UPDATE SET value = excluded.value`)
  ]);
  done = print;
}

/** Tests start over with an empty database. */
export const forgetSample = () => {
  done = '';
};
