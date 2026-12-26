import { useState, type FormEvent } from 'react';
import type { AnimalInput } from '~/server/staff';
import { blank, bornFrom, SEXES, SIZES, SPECIES, type Unit } from './facts';
import { Taps, Title, useDo, useGo, useStaff } from './kit';
import { PhotoPicker, PHOTO_TIP } from './PhotoPicker';
import { sharePicture, type Ready } from './photos';

/** 1 minute, 1 hand: a photo, a name, and a few taps. The rest can wait. */
export function AnimalNew() {
  const { addPhoto, say } = useStaff();
  const go = useGo();
  const { go: send, fields } = useDo();
  const [animal, setAnimal] = useState<AnimalInput>(() => blank('dog'));
  const [size, setSize] = useState('m');
  const [age, setAge] = useState('');
  const [unit, setUnit] = useState<Unit>('years');
  const [photos, setPhotos] = useState<Ready[]>([]);
  const [step, setStep] = useState('');
  const set = (change: Partial<AnimalInput>) => setAnimal((old) => ({ ...old, ...change }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setStep('Saving…');
    const made = await send('animal.save', { ...animal, bornOn: age ? bornFrom(Number(age), unit) : '' });
    if (!made) return setStep('');
    let lost = 0;
    for (const [i, photo] of photos.entries()) {
      setStep(`Sending photo ${i + 1} of ${photos.length}…`);
      const sent = await addPhoto(made.id, `${animal.name}, ${animal.breed || animal.species}`, photo).catch(() => null);
      if (!sent?.ok) lost++;
    }
    const best = photos.find((photo) => photo.kind === 'cutout') ?? photos[0];
    if (best) {
      const share = await sharePicture(animal.name, best).catch(() => null);
      if (share) await addPhoto(made.id, animal.name, share).catch(() => null);
    }
    say(lost > 0 ? `${animal.name} is in, but ${lost} of the photos didn’t arrive. Add them again here.` : `${animal.name} is in. The page says “Not ready yet” until you change that.`, lost > 0);
    await go(`animals/${made.id}`);
  };
  return (
    <>
      <Title>New here</Title>
      <form method='post' onSubmit={save} className='form'>
        <div className='field'>
          <PhotoPicker label={photos.length ? 'Another photo' : 'Take a photo'} onReady={(more) => setPhotos((old) => [...old, ...more].slice(0, 5))} />
          <p className='why' style={{ marginTop: 10 }}>
            {PHOTO_TIP}
          </p>
          {photos.length > 0 && (
            <ul className='s-photos'>
              {photos.map((photo) => (
                <li key={photo.preview}>
                  <img src={photo.preview} alt='' />
                  <button type='button' className='btn btn-line' onClick={() => setPhotos((old) => old.filter((item) => item !== photo))}>
                    Take out
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className='field'>
          <label htmlFor='name'>Name</label>
          <input id='name' className='input' required maxLength={40} autoComplete='off' value={animal.name} aria-invalid={fields.name ? true : undefined} onChange={(event) => set({ name: event.target.value })} />
          {fields.name && <p className='problem'>{fields.name}</p>}
        </div>
        <Taps
          name='species'
          label='What is it?'
          value={animal.species}
          options={SPECIES}
          onPick={(species) => {
            const { name, sex, breed, line } = animal;
            setAnimal({ ...blank(species), name, sex, breed, line });
            setSize('m');
          }}
        />
        <Taps
          name='size'
          label='How tall, floor to ears?'
          value={size}
          options={SIZES[animal.species]}
          onPick={(value) => {
            setSize(value);
            set({ standsCm: SIZES[animal.species].find((item) => item.value === value)!.cm });
          }}
        />
        <div className='field'>
          <label htmlFor='age'>Age, a guess is fine</label>
          <div className='s-row'>
            <input id='age' className='input' style={{ maxWidth: 120 }} inputMode='decimal' required pattern='[0-9]+([.][0-9]+)?' value={age} aria-invalid={fields.bornOn ? true : undefined} onChange={(event) => setAge(event.target.value)} />
            <div className='taps' role='radiogroup' aria-label='Unit'>
              {(['weeks', 'months', 'years'] as const).map((value) => (
                <label className='tap' key={value}>
                  <input type='radio' name='unit' checked={unit === value} onChange={() => setUnit(value)} />
                  <span>{value}</span>
                </label>
              ))}
            </div>
          </div>
          {fields.bornOn && <p className='problem'>{fields.bornOn}</p>}
        </div>
        <Taps name='sex' label='Sex' value={animal.sex as ''} options={SEXES as unknown as Array<{ value: ''; label: string }>} onPick={(sex) => set({ sex })} />
        <div className='field'>
          <label htmlFor='breed'>Breed, or what it looks like</label>
          <input id='breed' className='input' maxLength={60} value={animal.breed} onChange={(event) => set({ breed: event.target.value })} />
        </div>
        <div className='field'>
          <label htmlFor='line'>1 line about them</label>
          <p className='why'>What would you tell a friend at the front door?</p>
          <input id='line' className='input' maxLength={140} value={animal.line} onChange={(event) => set({ line: event.target.value })} />
        </div>
        <button className='btn btn-poppy s-wide' disabled={Boolean(step)}>
          {step || `Add ${animal.name || 'them'}`}
        </button>
      </form>
    </>
  );
}
