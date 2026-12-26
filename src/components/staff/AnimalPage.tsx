import { useRef, useState } from 'react';
import { ageLabel, clock, localDate, localParts, longDate, plural } from '~/domain/dates';
import { STATUS_LABEL, type Status } from '~/domain/types';
import { calm, walkOff } from '~/components/site/going-home';
import { fileOf, standing } from '~/components/site/pics';
import { ago, Taps, Title, To, useDo, useRead, useStaff, Wait } from './kit';
import { PhotoPicker, PHOTO_TIP } from './PhotoPicker';
import { sharePicture } from './photos';

const NEXT: Array<{ value: Status; label: string }> = [
  { value: 'available', label: 'Available' },
  { value: 'hold', label: 'On hold' },
  { value: 'foster', label: 'In foster' },
  { value: 'notready', label: 'Not ready yet' },
  { value: 'adopted', label: 'Went home' }
];

export function AnimalPage({ id }: { id: string }) {
  const { data, problem, again } = useRead('animal.get', { id });
  const { addPhoto, say, base } = useStaff();
  const { go, busy, fields } = useDo();
  const [to, setTo] = useState<Status | ''>('');
  const [who, setWho] = useState('');
  const [line, setLine] = useState('');
  const [gone, setGone] = useState('');
  const [sending, setSending] = useState(false);
  const [kind, setKind] = useState<'staff' | 'medical'>('staff');
  const [note, setNote] = useState('');
  const stand = useRef<HTMLDivElement>(null);
  if (!data) return <Wait problem={problem} again={again} />;
  const { animal, heldFor, notes, changes, waiting } = data;
  const pic = standing({ ...animal, photo: animal.photos[0] });
  const holder = waiting.find((row) => row.id === heldFor);
  const here = animal.status !== 'adopted';

  const change = async () => {
    if (!to) return;
    const result = await go('animal.status', { id, from: animal.status, to, wentTo: line, applicationId: who || null }, to === 'adopted' ? undefined : `${animal.name}: ${STATUS_LABEL[to].toLowerCase()}.`);
    if (!result) return void again();
    if (to === 'adopted') {
      setGone(line);
      stand.current?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
      if (stand.current) await walkOff(stand.current, animal.faces);
      say(result.waiting > 0 ? `${animal.name} went home. ${plural(result.waiting, 'person is', 'people are')} still waiting for an answer.` : `${animal.name} went home.`);
    }
    setTo('');
    setWho('');
    void again();
  };
  return (
    <>
      <Title
        end={
          <To to={`animals/${id}/edit`} className='btn btn-line'>
            Edit
          </To>
        }
      >
        {animal.name}
      </Title>
      <p>
        {animal.breed}, {ageLabel(animal.bornOn, localDate(new Date()))}. Here since {longDate(animal.arrivedOn)}.{' '}
        {base === '/dashboard' && (
          <a className='link' href={`/animals/${animal.slug}`}>
            See the public page
          </a>
        )}
      </p>
      <div className='s-floor'>
        {here && pic ? (
          <div ref={stand} className='s-stand'>
            <div className='stride'>
              <img src={pic.src} alt={pic.alt} />
            </div>
          </div>
        ) : (
          <p className='s-gone'>
            <b className='name'>{here ? 'No photo yet' : 'Went home'}</b>
            {here ? '' : gone || animal.wentTo}
          </p>
        )}
      </div>
      {!here && waiting.length > 0 && (
        <div className='say' style={{ marginTop: 26 }}>
          <p>
            <strong>{plural(waiting.length, 'person is', 'people are')} still waiting for {animal.name}.</strong>{' '}
            <To to={`requests/${id}`} className='link'>
              Write to them now
            </To>
            , while you still know why.
          </p>
        </div>
      )}
      <div className='s-cols'>
        <section>
          <h2 className='mid name'>{here ? `Now: ${STATUS_LABEL[animal.status].toLowerCase()}` : 'Came back?'}</h2>
          {holder && <p>Held for {holder.name}.</p>}
          <Taps
            name='status'
            label={here ? 'Change to' : 'It happens. Where are they now?'}
            value={to}
            options={NEXT.filter((item) => item.value !== animal.status && !(animal.resident && item.value === 'adopted'))}
            onPick={(value) => {
              setTo(value);
              setWho(value === 'adopted' || value === 'hold' ? (heldFor ?? '') : '');
            }}
          />
          {(to === 'hold' || to === 'adopted') && waiting.length > 0 && (
            <div className='field'>
              <label htmlFor='who'>{to === 'hold' ? 'For whom?' : 'With whom?'}</label>
              <select id='who' className='input' value={who} onChange={(event) => setWho(event.target.value)}>
                <option value=''>Somebody without a form</option>
                {waiting.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {to === 'adopted' && (
            <div className='field'>
              <label htmlFor='line'>Where did {animal.name} go?</label>
              <p className='why'>1 line, on the public page for good. First names are fine. No addresses.</p>
              <input id='line' className='input' maxLength={140} value={line} aria-invalid={fields.wentTo ? true : undefined} onChange={(event) => setLine(event.target.value)} />
              {fields.wentTo && <p className='problem'>{fields.wentTo}</p>}
            </div>
          )}
          {to && (
            <button type='button' className='btn btn-poppy s-wide' disabled={busy} onClick={change}>
              {busy ? 'Saving…' : to === 'adopted' ? `${animal.name} goes home` : `Change to “${STATUS_LABEL[to].toLowerCase()}”`}
            </button>
          )}
          <p style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 24 }}>
            {waiting.length > 0 && (
              <To to={`requests/${id}`} className='btn'>
                {plural(waiting.length, 'request')}
              </To>
            )}
            <To to={`animals/${id}/card`} className='btn btn-line'>
              Kennel card
            </To>
          </p>
        </section>
        <section>
          <h2 className='mid name'>Notes</h2>
          <form
            method='post'
            onSubmit={async (event) => {
              event.preventDefault();
              if (await go('animal.note', { animalId: id, kind, body: note }, 'Written down.')) {
                setNote('');
                void again();
              }
            }}
          >
            <Taps
              name='kind'
              label='Kind'
              value={kind}
              options={[
                { value: 'staff', label: 'For staff' },
                { value: 'medical', label: 'Medical' }
              ]}
              onPick={setKind}
            />
            <div className='field'>
              <label htmlFor='note'>Note</label>
              <p className='why'>Never on the public site.</p>
              <textarea id='note' className='input' style={{ minHeight: 96 }} maxLength={1500} value={note} onChange={(event) => setNote(event.target.value)} />
              {fields.body && <p className='problem'>{fields.body}</p>}
            </div>
            <button className='btn' disabled={busy || !note.trim()}>
              Write it down
            </button>
          </form>
          {notes.length > 0 && (
            <ul className='rows' style={{ marginTop: 24 }}>
              {notes.map((item) => (
                <li key={item.id} style={{ display: 'block' }}>
                  <strong>
                    {item.kind === 'medical' ? 'Medical. ' : ''}
                    {item.by}, {ago(item.at)}
                  </strong>
                  <br />
                  <span style={{ whiteSpace: 'pre-line' }}>{item.body}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <section style={{ marginTop: 44 }}>
        <h2 className='mid name'>Photos</h2>
        <ul className='s-photos'>
          {[...animal.photos.map((photo) => ({ ...photo, cut: false })), ...(animal.cutout ? [{ ...animal.cutout, cut: true }] : [])].map((photo) => (
            <li key={photo.src.slice(0, 200)} className={photo.cut ? 'is-cut' : undefined}>
              <img src={fileOf(photo.src, photo.cut ? '-s.webp' : '-480.webp')} alt={photo.alt} loading='lazy' />
              <button
                type='button'
                className='btn btn-line'
                disabled={busy}
                onClick={async () => {
                  if (!window.confirm(`Take this photo of ${animal.name} out? It’s gone from the site at once.`)) return;
                  await go('photo.remove', { animalId: id, src: photo.src }, 'The photo is out.');
                  void again();
                }}
              >
                Take out
              </button>
            </li>
          ))}
        </ul>
        <PhotoPicker
          busy={sending}
          onReady={async (photos) => {
            setSending(true);
            for (const photo of photos) {
              const sent = await addPhoto(id, `${animal.name}, ${animal.breed}`, photo).catch(() => null);
              if (!sent?.ok) say(sent?.message ?? 'No connection. The photo didn’t arrive.', true);
              else say('The photo is in. Say what’s in it under Edit.');
            }
            const best = photos.find((photo) => photo.kind === 'cutout') ?? photos[0]!;
            const share = await sharePicture(animal.name, best).catch(() => null);
            if (share) await addPhoto(id, animal.name, share).catch(() => null);
            setSending(false);
            void again();
          }}
        />
        <p className='why' style={{ marginTop: 10, maxWidth: '44em' }}>
          {PHOTO_TIP}
        </p>
      </section>
      <section style={{ marginTop: 44 }}>
        <h2 className='mid name'>Who changed what</h2>
        {changes.length === 0 && <p>Nothing yet.</p>}
        <ul className='rows'>
          {changes.map((row) => {
            const at = new Date(row.at);
            const status = (value: string) => STATUS_LABEL[value as Status]?.toLowerCase() ?? value;
            return (
              <li key={row.id}>
                <span>
                  <b>{row.by}</b>{' '}
                  {row.what === 'status' ? (row.from ? `changed “${status(row.from)}” to “${status(row.to)}”` : 'added this animal') : row.what === 'photo' ? (row.to ? 'added a photo' : 'took a photo out') : 'edited the facts'}
                </span>
                <span>
                  {longDate(localDate(at))}, {clock(localParts(at).time)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
