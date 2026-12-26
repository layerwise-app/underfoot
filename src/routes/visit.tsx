import { createFileRoute, Link } from '@tanstack/react-router';
import { shelter, type Weekday } from '~/shelter.config';
import { clock, longDate, weekday } from '~/domain/dates';
import { donationLink } from '~/domain/text';
import { Page } from '~/components/site/Shell';
import { getVisit } from '~/lib/api/public.functions';
import { shelterLd } from '~/lib/shelter-ld';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/visit')({
  loader: () => getVisit(),
  head: () =>
    seo({
      title: `Visit: hours and the way here, ${shelter.name}, Tulsa`,
      description: `${shelter.contact.street}, ${shelter.contact.city}. Open 6 days a week. Look for the red building that says FEED.`,
      path: '/visit',
      jsonLd: shelterLd()
    }),
  component: Visit
});

const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

function Visit() {
  const { today, open, needs } = Route.useLoaderData();
  const { contact, hours } = shelter;
  const address = `${contact.street}, ${contact.city}, ${contact.state} ${contact.zip}`;
  const give = shelter.parts.donations ? donationLink(shelter.donationUrl) : null;
  const closed = shelter.closedDates.filter((date) => date >= today).slice(0, 3);
  return (
    <Page wall open={open}>
      <section className='wall wrap' style={{ paddingTop: 'clamp(16px, 4vw, 56px)', paddingBottom: 'clamp(30px, 4vw, 56px)' }}>
        <h1 className='name' style={{ fontSize: 'clamp(3rem, 11vw, 10.6rem)', margin: '0 0 0.24em' }}>
          Look for FEED.
        </h1>
        <p className='lead' style={{ margin: 0 }}>
          <strong>{address}.</strong> Just come in. You don’t need a plan, a leash, or a reason.
        </p>
      </section>
      <div className='photo-wide'>
        <img
          src='/scene/feed-store-1280.webp'
          srcSet='/scene/feed-store-640.webp 640w, /scene/feed-store-1280.webp 1280w, /scene/feed-store-1920.webp 1920w'
          sizes='100vw'
          alt='A long red wooden building under a blue sky, with the word FEED in big letters on its front.'
          style={{ height: 'clamp(280px, 54vw, 780px)', objectFit: 'cover', objectPosition: '50% 40%' }}
        />
      </div>
      <section className='band wrap split'>
        <div>
          <h2 className='big'>Hours</h2>
          <ul className='rows'>
            {WEEK.map((day) => {
              const row = hours[day];
              return (
                <li key={day} style={day === weekday(today) ? { fontWeight: 800 } : undefined}>
                  <span>
                    {NAMES[day]}
                    {day === weekday(today) ? ', today' : ''}
                  </span>
                  <span>{row && !(day === weekday(today) && shelter.closedDates.includes(today)) ? `${clock(row.open)} to ${clock(row.close)}` : 'Closed, we clean'}</span>
                </li>
              );
            })}
          </ul>
          {closed.length > 0 && <p className='quiet'>Also closed on {closed.map(longDate).join('; ')}.</p>}
        </div>
        <div>
          <h2 className='big'>The way here</h2>
          <ul className='rows'>
            {contact.directions.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p style={{ marginTop: 24 }}>
            <a className='btn btn-line' href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`} rel='noopener noreferrer'>
              Open a map
            </a>
          </p>
        </div>
      </section>
      {shelter.parts.donations && (
        <section className='wall band wrap' id='needs'>
          <h2 className='big'>Bring this, if you want</h2>
          <ul className='rows' style={{ maxWidth: 760 }}>
            {needs.map((need) => (
              <li key={need.id}>
                <span>{need.label}</span>
                <b>{need.amount}</b>
              </li>
            ))}
          </ul>
          <p className='lead' style={{ maxWidth: '36em' }}>
            Staff changes this list during the day. If it’s on here, we’re out of it, or about to be.{' '}
            {give && (
              <>
                Money works too:{' '}
                <a className='link' href={give} rel='noopener'>
                  our donation page
                </a>{' '}
                is its own site, and it takes care of cards and receipts.
              </>
            )}
          </p>
        </section>
      )}
      <section className='band wrap'>
        <p className='lead' style={{ margin: 0 }}>
          Want time with 1 animal and nobody else?{' '}
          <Link className='link' to='/animals'>
            Pick who
          </Link>
          , and choose a visit in the form.
        </p>
      </section>
    </Page>
  );
}
