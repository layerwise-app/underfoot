import { useEffect, useState, type FormEvent } from 'react';
import { KIND_LABEL } from '~/domain/day';
import { toMinutes, toTime } from '~/domain/dates';
import { DAY_KINDS, type DayKind, type DayPart } from '~/domain/types';
import type { AnimalInput } from '~/server/staff';
import { SEXES, SPECIES, toInput } from './facts';
import { Taps, Title, To, useDo, useGo, useRead, Wait } from './kit';

const ANSWERS = [
  { value: 'yes', label: 'Yes' },
  { value: 'ask', label: 'Maybe' },
  { value: 'no', label: 'No' }
] as const;

export function AnimalEdit({ id }: { id: string }) {
  const { data, problem, again } = useRead('animal.get', { id });
  const { go: send, busy, fields } = useDo();
  const go = useGo();
  const [animal, setAnimal] = useState<AnimalInput | null>(null);
  const [alts, setAlts] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!data) return;
    setAnimal(toInput(data.animal));
    setAlts(Object.fromEntries([...data.animal.photos, ...(data.animal.cutout ? [data.animal.cutout] : [])].map((photo) => [photo.src, photo.alt])));
  }, [data]);
  if (!animal || !data) return <Wait problem={problem} again={again} />;
  const set = (change: Partial<AnimalInput>) => setAnimal({ ...animal, ...change });
  const fit = (change: Partial<AnimalInput['fit']>) => set({ fit: { ...animal.fit, ...change } });
  const part = (i: number, change: Partial<DayPart>) => set({ day: animal.day.map((row, at) => (at === i ? { ...row, ...change } : row)) });
  const text = (key: 'name' | 'breed' | 'weight' | 'line', label: string, max: number, hint?: string) => (
    <div className='field'>
      <label htmlFor={key}>{label}</label>
      {hint && <p className='why'>{hint}</p>}
      <input id={key} className='input' maxLength={max} value={animal[key]} aria-invalid={fields[key] ? true : undefined} onChange={(event) => set({ [key]: event.target.value })} />
      {fields[key] && <p className='problem'>{fields[key]}</p>}
    </div>
  );
  const number = (key: 'standsCm' | 'shoulderIn' | 'aloneHours' | 'feeDollars', label: string, max: number) => (
    <div className='field'>
      <label htmlFor={key}>{label}</label>
      <input id={key} className='input' type='number' inputMode='numeric' min={0} max={max} value={animal[key]} onChange={(event) => set({ [key]: Number(event.target.value) })} />
    </div>
  );
  const why = (key: 'kidsWhy' | 'dogsWhy' | 'catsWhy', label: string) => (
    <div className='field'>
      <label htmlFor={key}>{label}</label>
      <input id={key} className='input' maxLength={160} value={animal.fit[key]} onChange={(event) => fit({ [key]: event.target.value })} />
    </div>
  );
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (await send('animal.save', { ...animal, alts, day: [...animal.day].sort((a, b) => a.start - b.start) }, `${animal.name} is saved.`)) await go(`animals/${id}`);
  };
  return (
    <>
      <Title>Edit {data.animal.name}</Title>
      <form method='post' onSubmit={save} className='form'>
        {text('name', 'Name', 40)}
        {text('line', '1 line', 140, 'Honest, short, and not sad.')}
        <div className='field'>
          <label htmlFor='story'>Story</label>
          <p className='why'>Write it the way you’d say it while cleaning that kennel. An empty line starts a new paragraph. No medical details: they go in the notes.</p>
          <textarea id='story' className='input' style={{ minHeight: 260 }} maxLength={4000} value={animal.story} onChange={(event) => set({ story: event.target.value })} />
        </div>
        <Taps name='species' label='What is it?' value={animal.species} options={SPECIES} onPick={(species) => set({ species })} />
        {text('breed', 'Breed', 60)}
        <Taps name='sex' label='Sex' value={animal.sex as ''} options={SEXES as unknown as Array<{ value: ''; label: string }>} onPick={(sex) => set({ sex })} />
        <div className='s-pair'>
          <div className='field'>
            <label htmlFor='bornOn'>Born, about</label>
            <input id='bornOn' type='date' className='input' value={animal.bornOn} onChange={(event) => set({ bornOn: event.target.value })} />
            {fields.bornOn && <p className='problem'>{fields.bornOn}</p>}
          </div>
          {text('weight', 'Weight', 30)}
          {number('standsCm', 'Floor to ears, in cm', 220)}
          {number('shoulderIn', 'Shoulder, in inches', 60)}
          {number('aloneHours', 'Hours alone, at most', 12)}
          {number('feeDollars', 'Fee, in dollars', 2000)}
        </div>
        <Taps
          name='faces'
          label='In the cutout photo, which way do they look?'
          hint='They walk that way when they go home.'
          value={animal.faces as 'left'}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'right' as 'left', label: 'Right' },
            { value: 'front' as 'left', label: 'At me' }
          ]}
          onPick={(faces) => set({ faces })}
        />
        <Taps
          name='energy'
          label='Energy'
          value={String(animal.energy)}
          options={[
            { value: '1', label: 'Couch' },
            { value: '2', label: 'Around the block' },
            { value: '3', label: 'Never stops' }
          ]}
          onPick={(value) => set({ energy: Number(value) })}
        />
        <h2 className='mid name'>Who fits</h2>
        <Taps
          name='kids'
          label='Children'
          value={animal.fit.kidsFrom === null ? 'none' : String(animal.fit.kidsFrom)}
          options={[
            { value: '0', label: 'Any age' },
            { value: '5', label: 'From 5' },
            { value: '8', label: 'From 8' },
            { value: '12', label: 'From 12' },
            { value: 'none', label: 'No children' }
          ]}
          onPick={(value) => fit({ kidsFrom: value === 'none' ? null : Number(value) })}
        />
        {why('kidsWhy', 'Why? Visitors read this.')}
        <Taps name='dogs' label='Other dogs' value={animal.fit.dogs} options={ANSWERS} onPick={(dogs) => fit({ dogs })} />
        {why('dogsWhy', 'Why?')}
        <Taps name='cats' label='Cats' value={animal.fit.cats} options={ANSWERS} onPick={(cats) => fit({ cats })} />
        {why('catsWhy', 'Why?')}
        <Taps
          name='yard'
          label='A yard'
          value={animal.fit.yard}
          options={[
            { value: 'needed', label: 'Needed' },
            { value: 'nice', label: 'Nice' },
            { value: 'no', label: 'No need' }
          ]}
          onPick={(yard) => fit({ yard })}
        />
        <Taps
          name='experience'
          label='First animal?'
          value={animal.fit.experience ? 'no' : 'yes'}
          options={[
            { value: 'yes', label: 'Fine for a first animal' },
            { value: 'no', label: 'Needs experience' }
          ]}
          onPick={(value) => fit({ experience: value === 'no' })}
        />
        <h2 className='mid name'>Their day</h2>
        <p className='why'>This draws the line on the page. Medicine shows up in the list for today. Write what it’s in, not what it’s for: everybody can read this.</p>
        <ul className='s-day'>
          {animal.day.map((row, i) => (
            <li key={i}>
              <label>
                <span className='sr'>From</span>
                <input type='time' className='input' value={toTime(row.start)} onChange={(event) => event.target.value && part(i, { start: toMinutes(event.target.value) })} />
              </label>
              <label>
                <span className='sr'>To</span>
                <input type='time' className='input' value={toTime(Math.min(1439, row.end))} onChange={(event) => event.target.value && part(i, { end: toMinutes(event.target.value) })} />
              </label>
              <label>
                <span className='sr'>What</span>
                <select className='input' value={row.kind} onChange={(event) => part(i, { kind: event.target.value as DayKind })}>
                  {DAY_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {KIND_LABEL[kind]}
                    </option>
                  ))}
                </select>
              </label>
              <label className='s-day-text'>
                <span className='sr'>In words</span>
                <input className='input' maxLength={90} value={row.label} onChange={(event) => part(i, { label: event.target.value })} />
              </label>
              <button type='button' className='btn btn-line' aria-label={`Take out ${toTime(row.start)}`} onClick={() => set({ day: animal.day.filter((_, at) => at !== i) })}>
                Take out
              </button>
            </li>
          ))}
        </ul>
        <button
          type='button'
          className='btn btn-line'
          onClick={() => {
            const from = Math.min(1290, animal.day.at(-1)?.end ?? 420);
            set({ day: [...animal.day, { start: from, end: from + 30, kind: 'walk', label: '' }] });
          }}
        >
          Add to the day
        </button>
        {Object.keys(alts).length > 0 && (
          <>
            <h2 className='mid name' style={{ marginTop: 34 }}>
              Photos in words
            </h2>
            <p className='why'>For people who can’t see them. Say what the animal looks like and what it’s doing.</p>
            {[...data.animal.photos, ...(data.animal.cutout ? [data.animal.cutout] : [])].map((photo, i) => (
              <div className='field' key={photo.src}>
                <label htmlFor={`alt-${i}`}>{i < data.animal.photos.length ? `Photo ${i + 1}` : 'The cutout'}</label>
                <input id={`alt-${i}`} className='input' maxLength={240} value={alts[photo.src] ?? ''} onChange={(event) => setAlts({ ...alts, [photo.src]: event.target.value })} />
              </div>
            ))}
          </>
        )}
        <p className='step-go'>
          <button className='btn btn-poppy' disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <To to={`animals/${id}`} className='btn btn-line'>
            Leave it as it was
          </To>
        </p>
      </form>
    </>
  );
}
