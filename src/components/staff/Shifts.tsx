import { useState } from 'react';
import { addDays, clock, dayName, localDate, longDate, plural } from '~/domain/dates';
import { shelter } from '~/shelter.config';
import { Places } from '~/components/site/Places';
import { Export, Title, useDo, useRead, Wait } from './kit';

export function Shifts() {
  const today = localDate(new Date());
  const [week, setWeek] = useState(0);
  const { data, problem, again } = useRead('shift.week', { from: addDays(today, week * 7) });
  const { go, busy } = useDo();
  const days = [...new Set(data?.shifts.map((shift) => shift.date))];
  return (
    <>
      <Title end={<Export op='export.shifts' />}>Shifts</Title>
      <div className='filters' style={{ marginBottom: 22 }}>
        {Array.from({ length: shelter.limits.shiftWeeksAhead }, (_, i) => (
          <button key={i} type='button' className='s-filter' aria-pressed={i === week} onClick={() => setWeek(i)}>
            {i === 0 ? 'This week' : `In ${plural(i, 'week')}`}
          </button>
        ))}
      </div>
      {!data ? (
        <Wait problem={problem} again={again} />
      ) : (
        <div className='week'>
          {days.map((date) => (
            <div className='week-day' key={date}>
              <h2 className='mid name'>
                {dayName(date)}
                <span className='week-date'>{longDate(date)}</span>
              </h2>
              <div>
                {data.shifts
                  .filter((shift) => shift.date === date)
                  .map((shift) => {
                    const short = !shift.cancelled && shift.people.length < shift.needs;
                    return (
                      <details key={shift.id} className={`s-shift${shift.cancelled ? ' is-off' : ''}`}>
                        <summary>
                          <strong>{clock(shift.start)}</strong>
                          <span>
                            {shift.name}
                            {shift.cancelled ? ', cancelled' : ''}
                            <br />
                            {!shift.cancelled && <Places taken={shift.people.length} places={shift.places} />}
                            {short && <strong> Needs {shift.needs - shift.people.length} more.</strong>}
                          </span>
                        </summary>
                        <ul className='rows'>
                          {shift.people.length === 0 && <li>Nobody yet.</li>}
                          {shift.people.map((person) => (
                            <li key={person.id}>
                              <span>
                                <b>{person.name}</b>,{' '}
                                <a className='link' href={`tel:${person.phone.replace(/\D/g, '')}`}>
                                  {person.phone}
                                </a>
                                {person.about && (
                                  <>
                                    <br />
                                    {person.about}
                                  </>
                                )}
                              </span>
                              <button
                                type='button'
                                className='btn btn-line'
                                disabled={busy}
                                aria-label={`Take ${person.name} off`}
                                onClick={async () => {
                                  if (!window.confirm(`Take ${person.name} off this shift? Call them too: this doesn’t send an email.`)) return;
                                  await go('shift.remove', { signupId: person.id }, `${person.name} is off that shift.`);
                                  void again();
                                }}
                              >
                                Take off
                              </button>
                            </li>
                          ))}
                        </ul>
                        <p className='s-row' style={{ marginTop: 14 }}>
                          {!shift.cancelled && (
                            <>
                              <button type='button' className='btn btn-line' disabled={busy || shift.places <= 1} onClick={async () => (await go('shift.set', { id: shift.id, places: shift.places - 1 }, `${plural(shift.places - 1, 'place')} now.`), again())}>
                                1 place less
                              </button>
                              <button type='button' className='btn btn-line' disabled={busy} onClick={async () => (await go('shift.set', { id: shift.id, places: shift.places + 1 }, `${plural(shift.places + 1, 'place')} now.`), again())}>
                                1 place more
                              </button>
                            </>
                          )}
                          <button
                            type='button'
                            className='btn btn-line'
                            disabled={busy}
                            onClick={async () => {
                              if (!shift.cancelled && !window.confirm(`Cancel this shift? ${plural(shift.people.length, 'person gets', 'people get')} an email.`)) return;
                              const result = await go('shift.set', { id: shift.id, cancelled: !shift.cancelled }, shift.cancelled ? 'The shift is back on.' : undefined);
                              if (result && !shift.cancelled) await go('me', {}, `Cancelled. ${result.emailed} of ${result.people} got an email. Call the rest.`);
                              void again();
                            }}
                          >
                            {shift.cancelled ? 'Put it back on' : 'Cancel the shift'}
                          </button>
                        </p>
                      </details>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
