import { createFileRoute, Link } from '@tanstack/react-router';
import { shelter } from '~/shelter.config';
import { clock, dayName, longDate, shortDate } from '~/domain/dates';
import { News, SendForm } from '~/components/site/Form';
import { Page } from '~/components/site/Shell';
import { getMyShifts } from '~/lib/api/public.functions';
import { seo } from '~/utils/seo';

type Search = { news?: string; mail?: string };
export const Route = createFileRoute('/shifts/$token/')({
  validateSearch: (raw: Record<string, unknown>): Search =>
    Object.fromEntries(['news', 'mail'].filter((key) => typeof raw[key] === 'string').map((key) => [key, String(raw[key]).slice(0, 12)])),
  loader: ({ params }) => getMyShifts({ data: { token: params.token } }),
  head: () => {
    const tags = seo({ title: `Your shifts: ${shelter.name}`, noindex: true });
    return { ...tags, meta: [...tags.meta, { name: 'referrer', content: 'no-referrer' }] };
  },
  component: MyShifts
});

const NEWS: Record<string, string> = {
  on: 'You’re on. See you there.',
  off: 'You’re off that shift. Thanks for telling us early.',
  swapped: 'Swapped. Your old place is free for somebody else.',
  'emails-on': 'We’ll email you about your shifts again.',
  'emails-off': 'No more emails about shifts. Your shifts stay as they are.'
};

function MyShifts() {
  const me = Route.useLoaderData();
  const { token } = Route.useParams();
  const { news, mail } = Route.useSearch();
  if (!me)
    return (
      <Page wall>
        <section className='wall wrap' style={{ paddingTop: 40, paddingBottom: 90 }}>
          <h1 className='name' style={{ fontSize: 'clamp(3rem, 9vw, 8rem)', margin: '0 0 0.24em' }}>
            Wrong key.
          </h1>
          <p className='lead'>This link doesn’t open a volunteer page. Check that you copied all of it, or call <span className='tel'>{shelter.contact.phone}</span>.</p>
        </section>
      </Page>
    );
  return (
    <Page wall>
      <section className='wall wrap' style={{ paddingTop: 'clamp(16px, 3vw, 44px)', paddingBottom: 'clamp(36px, 5vw, 64px)' }}>
        <News text={news ? NEWS[news] : undefined} mail={mail} />
        <h1 className='name' style={{ fontSize: 'clamp(3rem, 10vw, 9rem)', margin: '0 0 0.24em' }}>
          Hi, {me.name.split(' ')[0]}.
        </h1>
        <p className='lead' style={{ margin: 0 }}>
          {me.shifts.length === 0 ? 'You aren’t on a shift right now.' : 'These are yours. Swap or cancel here, any time before they start.'}
        </p>
      </section>
      <section className='band wrap'>
        <div className='week'>
          {me.shifts.map((shift) => (
            <div className='week-day' key={shift.id}>
              <h2 className='mid name'>
                {dayName(shift.date)}
                <span className='week-date'>{longDate(shift.date)}</span>
              </h2>
              <div>
                <p className='lead' style={{ margin: '0 0 6px' }}>
                  <strong>
                    {clock(shift.start)} to {clock(shift.end)}. {shift.name}.
                  </strong>{' '}
                  {shift.cancelled ? 'We cancelled this shift. Please don’t come.' : shift.what}
                </p>
                {!shift.cancelled && (
                  <>
                    <p>
                      <a className='link' href={`/calendar/${shift.id}.ics`} download>
                        Put it in your calendar
                      </a>
                    </p>
                    <div className='shift-do'>
                      <SendForm what='swap' className='swap'>
                        {({ busy }) => (
                          <>
                            <input type='hidden' name='token' value={token} />
                            <input type='hidden' name='shift' value={shift.id} />
                            <label>
                              <span className='sr'>Swap {shift.name} for</span>
                              <select className='input' name='to' required defaultValue=''>
                                <option value='' disabled>
                                  Swap for…
                                </option>
                                {me.open.map((other) => (
                                  <option key={other.id} value={other.id}>
                                    {shortDate(other.date)}, {clock(other.start)}: {other.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button className='btn' disabled={busy}>
                              Swap
                            </button>
                          </>
                        )}
                      </SendForm>
                      <SendForm what='leave' className='leave'>
                        {({ busy }) => (
                          <>
                            <input type='hidden' name='token' value={token} />
                            <input type='hidden' name='shift' value={shift.id} />
                            <button className='btn btn-line' disabled={busy}>
                              I can’t come
                            </button>
                          </>
                        )}
                      </SendForm>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
        <p style={{ marginTop: 34 }}>
          <Link className='btn btn-poppy' to='/volunteer'>
            {me.shifts.length === 0 ? 'Pick a shift' : 'Pick another shift'}
          </Link>
        </p>
        <SendForm what='emails' className='form is-small'>
          {({ busy }) => (
            <>
              <input type='hidden' name='token' value={token} />
              <input type='hidden' name='on' value={me.emails ? '0' : '1'} />
              <p>{me.emails ? 'We email you when you join, swap, or leave a shift, and when we have to cancel.' : 'You turned off emails about shifts.'}</p>
              <button className='btn btn-line' disabled={busy}>
                {me.emails ? 'Stop these emails' : 'Send them again'}
              </button>
            </>
          )}
        </SendForm>
      </section>
    </Page>
  );
}
