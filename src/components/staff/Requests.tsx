import { useEffect, useState } from 'react';
import { clock, dayOf, plural, shortDate, slotLabel } from '~/domain/dates';
import { ADOPT_STEPS, FOSTER_FIELDS } from '~/domain/forms';
import { kindNo, NO_REASONS, yesLetter } from '~/domain/letters';
import { STATUS_LABEL } from '~/domain/types';
import type { OpOutput } from '~/server/staff';
import { shelter } from '~/shelter.config';
import { ago, Export, Taps, Title, To, useDo, useRead, useStaff, Wait } from './kit';

export const REQUEST_LABEL: Record<string, string> = { new: 'New', reading: 'Being read', yes: 'Yes', no: 'No', home: 'Went home together', withdrawn: 'Taken back' };
const RULE = `Names, addresses, and answers of closed requests are deleted ${shelter.limits.deleteDetailsAfterDays} days after the answer, when somebody opens this list.`;

export function RequestList() {
  const { data, problem, again } = useRead('request.list', {});
  const [closed, setClosed] = useState(false);
  if (!data)
    return (
      <>
        <Title>Requests</Title>
        <Wait problem={problem} again={again} />
      </>
    );
  const rows = data.applications.filter((row) => Boolean(row.closedAt) === closed);
  const animals = [...new Map(rows.map((row) => [row.animalId, row.animal])).entries()];
  const offers = data.fosters.filter((row) => !row.closedAt).length;
  return (
    <>
      <Title end={<Export op='export.requests' />}>Requests</Title>
      {data.deleted > 0 && (
        <div className='say'>
          <p>
            <strong>Just deleted the details of {plural(data.deleted, 'old request')}.</strong> {RULE}
          </p>
        </div>
      )}
      <div className='filters' style={{ marginBottom: 22 }}>
        <button type='button' className='s-filter' aria-pressed={!closed} onClick={() => setClosed(false)}>
          Open
        </button>
        <button type='button' className='s-filter' aria-pressed={closed} onClick={() => setClosed(true)}>
          Closed
        </button>
        <To to='foster' className='s-filter'>
          Foster offers{offers ? `, ${offers}` : ''}
        </To>
      </div>
      {animals.length === 0 && <p className='lead'>{closed ? 'Nothing is closed yet.' : 'Nobody is waiting. Enjoy it.'}</p>}
      {animals.map(([id, name]) => {
        const mine = rows.filter((row) => row.animalId === id);
        return (
          <section key={id} className='s-group'>
            <div className='s-title is-small-title'>
              <h2 className='mid name'>{name}</h2>
              <To to={`requests/${id}`} className='btn' label={`Open the ${mine.length} for ${name}`}>
                {mine.length > 1 ? `Compare ${mine.length}` : 'Open'}
              </To>
            </div>
            <ul className='rows'>
              {mine.map((row) => (
                <li key={row.id}>
                  <span>
                    <b>{row.name ?? 'Details deleted'}</b>, {ago(row.createdAt)}
                    {row.slot && `. Visit ${shortDate(row.slot)}, ${clock(row.slot.slice(11))}`}
                  </span>
                  <strong>{REQUEST_LABEL[row.status]}</strong>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className='why' style={{ marginTop: 34 }}>
        {RULE}
      </p>
    </>
  );
}

type Person = OpOutput<'request.animal'>['applications'][number];
const FIELDS = ADOPT_STEPS.flatMap((step) => step.fields).filter((field) => !['name', 'email', 'phone', 'street', 'city', 'zip'].includes(field.name));
const SHORT: Record<string, string> = { home: 'Home', people: 'Who lives there', pets: 'Animals there', away: 'Nobody home', reason: 'Why this animal', past: 'Animals before' };
const AWAY: Record<string, number> = { 'Up to 3 hours': 3, '4 to 6 hours': 6, '7 to 9 hours': 9, 'More than 9 hours': 10 };

/** Everybody who asked for 1 animal, next to each other. On a phone, swipe. */
export function SideBySide({ animalId }: { animalId: string }) {
  const { data, problem, again } = useRead('request.animal', { animalId });
  const [closed, setClosed] = useState(false);
  if (!data) return <Wait problem={problem} again={again} />;
  const { animal, heldFor, applications } = data;
  const shown = applications.filter((row) => closed || !row.closedAt);
  const hidden = applications.length - shown.length;
  const { fit } = animal;
  return (
    <>
      <Title
        end={
          <To to={`animals/${animalId}`} className='btn btn-line'>
            {animal.name}’s page
          </To>
        }
      >
        Who gets {animal.name}?
      </Title>
      <p className='lead'>
        {STATUS_LABEL[animal.status]}. Does {animal.aloneHours} hours alone. Children: {fit.kidsFrom === null ? 'none' : fit.kidsFrom === 0 ? 'any age' : `${fit.kidsFrom} and up`}. Dogs: {fit.dogs === 'ask' ? 'maybe' : fit.dogs}. Cats: {fit.cats === 'ask' ? 'maybe' : fit.cats}.
      </p>
      {shown.length === 0 ? (
        <p className='lead'>No open requests for {animal.name}.</p>
      ) : (
        <div className='s-side' style={{ '--rows': 5 + FIELDS.length } as React.CSSProperties} tabIndex={0} role='group' aria-label='Applications side by side'>
          {shown.map((row) => (
            <Application key={row.id} row={row} animal={animal} held={heldFor === row.id} again={again} />
          ))}
        </div>
      )}
      {hidden > 0 && (
        <p>
          <button type='button' className='btn btn-line' onClick={() => setClosed(true)}>
            Show {plural(hidden, 'closed request')} too
          </button>
        </p>
      )}
    </>
  );
}

function Application({ row, animal, held, again }: { row: Person; animal: OpOutput<'request.animal'>['animal']; held: boolean; again: () => void }) {
  const { go, busy } = useDo();
  const [open, setOpen] = useState<'' | 'yes' | 'no' | 'visit'>('');
  const [note, setNote] = useState('');
  const long = (AWAY[row.answers?.away ?? ''] ?? 0) > animal.aloneHours;
  if (row.scrubbedAt)
    return (
      <article className='s-person'>
        <h2 className='mid name'>Deleted</h2>
        <p>
          {REQUEST_LABEL[row.status]}, {dayOf(row.closedAt ?? 0)}. {row.reason}
        </p>
      </article>
    );
  return (
    <article className='s-person' aria-label={row.name ?? undefined}>
      <header>
        <h2 className='mid name'>{row.name}</h2>
        <p>
          <strong>
            {REQUEST_LABEL[row.status]}
            {held ? `, ${animal.name} is held for them` : ''}
          </strong>
          , sent {ago(row.createdAt)}
        </p>
      </header>
      <p>
        <a className='link' href={`tel:${row.phone?.replace(/\D/g, '')}`}>
          {row.phone}
        </a>
        <br />
        <a className='link' href={`mailto:${row.email}`}>
          {row.email}
        </a>
        <br />
        {row.street}, {row.city} {row.zip}
      </p>
      <div>
        <p style={{ margin: 0 }}>
          <strong>Visit:</strong> {row.slot ? slotLabel(row.slot) : 'not set'}.{' '}
          {!row.closedAt && (
            <button type='button' className='link as-text' onClick={() => setOpen(open === 'visit' ? '' : 'visit')}>
              {row.slot ? 'Change' : 'Set a time'}
            </button>
          )}
        </p>
        {open === 'visit' && <VisitPicker row={row} done={() => (setOpen(''), again())} />}
      </div>
      {FIELDS.map((field) => (
        <div key={field.name} className={field.name === 'away' && long ? 's-flag' : undefined}>
          <h3>{SHORT[field.name]}</h3>
          <p>
            {row.answers?.[field.name] ? (field.options?.find((option) => option.value === row.answers![field.name])?.label ?? row.answers[field.name]) : 'No answer'}
            {field.name === 'away' && long && ` That’s more than the ${animal.aloneHours} ${animal.name} can do.`}
          </p>
        </div>
      ))}
      <div>
        <h3>Notes</h3>
        {row.notes.map((item) => (
          <p key={item.id}>
            <strong>{item.by}:</strong> {item.body}
          </p>
        ))}
        {!row.closedAt && (
          <form
            method='post'
            className='s-note'
            onSubmit={async (event) => {
              event.preventDefault();
              if (await go('request.note', { applicationId: row.id, body: note }, 'Written down.')) {
                setNote('');
                again();
              }
            }}
          >
            <input className='input' aria-label={`A note about ${row.name}`} placeholder='Only staff sees this' maxLength={1500} value={note} onChange={(event) => setNote(event.target.value)} />
            <button className='btn btn-line' disabled={busy || !note.trim()}>
              Add
            </button>
          </form>
        )}
      </div>
      <footer>
        {row.closedAt ? (
          <p>
            <strong>{row.reason ?? REQUEST_LABEL[row.status]}.</strong> {row.answeredBy ? `Answered by ${row.answeredBy}.` : ''}
          </p>
        ) : (
          <>
            <p className='s-row'>
              {row.status !== 'yes' && (
                <button type='button' className='btn' onClick={() => setOpen(open === 'yes' ? '' : 'yes')}>
                  Say yes
                </button>
              )}
              <button type='button' className='btn btn-line' onClick={() => setOpen(open === 'no' ? '' : 'no')}>
                Say no
              </button>
              {!held && (animal.status === 'available' || animal.status === 'foster' || animal.status === 'notready') && (
                <button
                  type='button'
                  className='btn btn-line'
                  disabled={busy}
                  onClick={async () => {
                    await go('animal.status', { id: animal.id, from: animal.status, to: 'hold', applicationId: row.id }, `${animal.name} is on hold for ${row.name}.`);
                    again();
                  }}
                >
                  Hold {animal.name} for them
                </button>
              )}
            </p>
            {(open === 'yes' || open === 'no') && (
              <Letter
                key={open}
                yes={open === 'yes'}
                person={row.name ?? ''}
                about={animal.name}
                send={(input) => go('request.answer', { applicationId: row.id, ...input })}
                done={() => (setOpen(''), again())}
              />
            )}
          </>
        )}
      </footer>
    </article>
  );
}

function VisitPicker({ row, done }: { row: Person; done: () => void }) {
  const { data, problem, again } = useRead('slots', {});
  const { go, busy } = useDo();
  const { base } = useStaff();
  const [slot, setSlot] = useState('');
  if (!data) return <Wait problem={problem} again={again} />;
  const save = async (value: string) => {
    const result = await go('request.visit', { applicationId: row.id, slot: value });
    if (result) done();
    else void again();
  };
  return (
    <div className='s-visit'>
      <select className='input' aria-label='Free visit times' value={slot} onChange={(event) => setSlot(event.target.value)}>
        <option value=''>Pick a free time</option>
        {data.map((item) => (
          <option key={item} value={item}>
            {shortDate(item)}, {clock(item.slice(11))}
          </option>
        ))}
      </select>
      <p className='s-row'>
        <button type='button' className='btn' disabled={busy || !slot} onClick={() => save(slot)}>
          Save{base === '/dashboard' ? ' and email them' : ''}
        </button>
        {row.slot && (
          <button type='button' className='btn btn-line' disabled={busy} onClick={() => save('')}>
            Cancel the visit
          </button>
        )}
      </p>
    </div>
  );
}

/** A draft, never a form letter: staff reads it, changes it, and sends it. */
function Letter({
  yes,
  person,
  about,
  send,
  done
}: {
  yes: boolean;
  person: string;
  about: string;
  send: (input: { yes: boolean; reason?: string; detail?: string; answer: string }) => Promise<{ emailed: boolean } | null>;
  done: () => void;
}) {
  const { name, say, base } = useStaff();
  const signer = name === 'You' ? 'Renee' : name.split(' ')[0]!;
  const [reason, setReason] = useState('');
  const [detail, setDetail] = useState('');
  const [text, setText] = useState(() => (yes ? yesLetter(person, about, signer) : ''));
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!yes && reason && !touched) setText(kindNo(reason, person, about, signer));
  }, [yes, reason, touched, person, about, signer]);
  const ready = yes || (reason && (reason !== 'other' || detail.trim()));
  return (
    <div className='s-letter'>
      {!yes && (
        <>
          <Taps name={`reason-${person}`} label='Why not?' hint='Only staff sees this. It stays in the record.' value={reason} options={NO_REASONS} onPick={setReason} />
          <div className='field'>
            <label>
              In your words{reason === 'other' ? '' : ', if there’s more'}
              <input className='input' maxLength={300} value={detail} onChange={(event) => setDetail(event.target.value)} />
            </label>
          </div>
        </>
      )}
      {(yes || reason) && (
        <>
          <label className='field' style={{ display: 'block' }}>
            <strong>The letter {person.split(' ')[0]} gets</strong>
            <span className='why' style={{ display: 'block' }}>
              It’s a draft. Read it out loud 1 time, and make it yours.
            </span>
            <textarea
              className='input'
              style={{ minHeight: 330 }}
              maxLength={4000}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setTouched(true);
              }}
            />
          </label>
          <button
            type='button'
            className='btn btn-poppy s-wide'
            disabled={busy || !ready || !text.trim()}
            onClick={async () => {
              setBusy(true);
              const result = await send({ yes, ...(yes ? {} : { reason, detail }), answer: text });
              setBusy(false);
              if (!result) return;
              say(base === '/demo' ? 'Saved. In the real thing, the letter goes out now.' : result.emailed ? 'Sent, and it’s on their page too.' : 'Saved, and it’s on their page. The email didn’t go out, so please call them.', !result.emailed && base === '/dashboard');
              done();
            }}
          >
            {busy ? 'Sending…' : 'I read it. Send it.'}
          </button>
        </>
      )}
    </div>
  );
}

export function FosterOffers() {
  const { data, problem, again } = useRead('request.list', {});
  const { go } = useDo();
  const [open, setOpen] = useState('');
  return (
    <>
      <Title
        end={
          <To to='requests' className='btn btn-line'>
            Adoption requests
          </To>
        }
      >
        Foster offers
      </Title>
      {!data ? (
        <Wait problem={problem} again={again} />
      ) : data.fosters.length === 0 ? (
        <p className='lead'>No offers yet.</p>
      ) : (
        <div className='s-side' style={{ '--rows': 11 } as React.CSSProperties} tabIndex={0} role='group' aria-label='Offers side by side'>
          {data.fosters.map((row) => (
            <article className='s-person' key={row.id}>
              <header>
                <h2 className='mid name'>{row.name ?? 'Deleted'}</h2>
                <p>
                  <strong>{REQUEST_LABEL[row.status]}</strong>, sent {ago(row.createdAt)}
                </p>
              </header>
              {!row.scrubbedAt && (
                <>
                  <p>
                    <a className='link' href={`tel:${row.phone?.replace(/\D/g, '')}`}>
                      {row.phone}
                    </a>
                    <br />
                    {row.email}
                    <br />
                    {row.street}, {row.city} {row.zip}
                  </p>
                  {FOSTER_FIELDS.filter((field) => row.answers?.[field.name]).map((field) => (
                    <div key={field.name}>
                      <h3>{{ home: 'Home', people: 'Who lives there', pets: 'Animals there', who: 'Can take', howlong: 'For', notes: 'Also' }[field.name] ?? field.label}</h3>
                      <p>{field.options?.find((option) => option.value === row.answers![field.name])?.label ?? row.answers![field.name]}</p>
                    </div>
                  ))}
                </>
              )}
              <footer>
                {row.closedAt ? (
                  <p>{row.reason ?? REQUEST_LABEL[row.status]}</p>
                ) : (
                  <>
                    <p className='s-row'>
                      {row.status !== 'yes' && (
                        <button type='button' className='btn' onClick={() => setOpen(`yes-${row.id}`)}>
                          Say yes
                        </button>
                      )}
                      <button type='button' className='btn btn-line' onClick={() => setOpen(`no-${row.id}`)}>
                        {row.status === 'yes' ? 'Close it' : 'Say no'}
                      </button>
                    </p>
                    {(open === `yes-${row.id}` || open === `no-${row.id}`) && (
                      <Letter
                        key={open}
                        yes={open.startsWith('yes')}
                        person={row.name ?? ''}
                        about='fostering'
                        send={(input) => go('foster.answer', { id: row.id, ...input })}
                        done={() => (setOpen(''), void again())}
                      />
                    )}
                  </>
                )}
              </footer>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
