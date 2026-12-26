import { clock, dayName, longDate, plural, shortDate } from '~/domain/dates';
import { ago, Title, To, useDo, useRead, useStaff, Wait } from './kit';

export function Today() {
  const { data, problem, again } = useRead('today', {});
  const { name, say } = useStaff();
  const { go, busy } = useDo();
  if (!data)
    return (
      <>
        <Title>Today</Title>
        <Wait problem={problem} again={again} />
      </>
    );
  const { visits, applications, fosters, medicine, shifts } = data;
  const due = medicine?.filter((dose) => !dose.done) ?? [];
  return (
    <>
      <Title>{dayName(data.date)}</Title>
      <p className='lead'>
        {longDate(data.date)}. Hi, {name === 'You' ? 'there' : name.split(' ')[0]}.{' '}
        {[visits && plural(visits.length, 'visit'), applications && plural(applications.length, 'new application'), medicine && plural(due.length, 'dose')].filter(Boolean).join(', ')}
        {visits ? '.' : ''}
      </p>
      <div className='s-today'>
        {medicine && (
          <section>
            <h2 className='mid name'>Medicine</h2>
            {medicine.length === 0 && <p>Nobody needs any today.</p>}
            <ul className='rows'>
              {medicine.map((dose) => (
                <li key={`${dose.animalId}-${dose.start}`} className={dose.done ? 's-dose is-done' : 's-dose'}>
                  <span>
                    <b>{clock(dose.start)}</b> <To to={`animals/${dose.animalId}`} className='link'>{dose.animal}</To>
                    <br />
                    {dose.label}
                  </span>
                  {dose.done ? (
                    <span className='s-given'>
                      Given, {dose.done.by}
                    </span>
                  ) : (
                    <button
                      type='button'
                      className='btn'
                      disabled={busy}
                      aria-label={`${dose.animal}, ${clock(dose.start)}: given`}
                      onClick={async () => {
                        await go('medicine.given', { animalId: dose.animalId, start: dose.start }, `${dose.animal}, ${clock(dose.start)}: written down.`);
                        void again();
                      }}
                    >
                      Given
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {visits && (
          <section>
            <h2 className='mid name'>Visits</h2>
            {visits.length === 0 && <p>No visits today. Somebody may still walk in.</p>}
            <ul className='rows'>
              {visits.map((visit) => (
                <li key={visit.applicationId}>
                  <span>
                    <b>{clock(visit.slot.slice(11))}</b>{' '}
                    <To to={`requests/${visit.animalId}`} className='link'>
                      {visit.animal}
                    </To>{' '}
                    with {visit.person}
                  </span>
                  {visit.phone && (
                    <a className='btn btn-line' href={`tel:${visit.phone.replace(/\D/g, '')}`}>
                      Call
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {applications && (
          <section>
            <h2 className='mid name'>New applications</h2>
            {applications.length === 0 && <p>All read. Go outside for a minute.</p>}
            <ul className='rows'>
              {applications.map((row) => (
                <li key={row.id}>
                  <span>
                    <b>{row.person}</b> asks for {row.animal}
                    <br />
                    {ago(row.sentAt)}
                  </span>
                  <To to={`requests/${row.animalId}`} className='btn btn-line' label={`Read ${row.person}’s application`}>
                    Read
                  </To>
                </li>
              ))}
              {fosters ? (
                <li>
                  <span>
                    <b>{plural(fosters, 'foster offer')}</b>
                  </span>
                  <To to='foster' className='btn btn-line'>
                    Read
                  </To>
                </li>
              ) : null}
            </ul>
          </section>
        )}
        {shifts && (
          <section>
            <h2 className='mid name'>Shifts that need people</h2>
            {shifts.length === 0 && <p>The next 3 days have enough people. Really.</p>}
            <ul className='rows'>
              {shifts.map((shift) => (
                <li key={shift.id} className='s-stack'>
                  <span>
                    <b>
                      {shift.date === data.date ? 'Today' : shortDate(shift.date)}, {clock(shift.start)}
                    </b>{' '}
                    {shift.name}
                    <br />
                    {plural(shift.taken, 'person', 'people')}, needs {shift.needs}
                  </span>
                  <button
                    type='button'
                    className='btn btn-line'
                    onClick={async () => {
                      const text = `Can you help? ${shift.name}, ${shortDate(shift.date)}, ${clock(shift.start)} to ${clock(shift.end)}: ${window.location.origin}/volunteer?shift=${shift.id}`;
                      await navigator.clipboard.writeText(text).then(
                        () => say('A message with the link is copied. Paste it anywhere.'),
                        () => say(text)
                      );
                    }}
                  >
                    Copy a message
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
