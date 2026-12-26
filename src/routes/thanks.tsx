import { createFileRoute, Link } from '@tanstack/react-router';
import { shelter } from '~/shelter.config';
import { Page } from '~/components/site/Shell';
import { seo } from '~/utils/seo';

type Search = { for?: string; news?: string; mail?: string; visit?: string };
export const Route = createFileRoute('/thanks')({
  validateSearch: (raw: Record<string, unknown>): Search =>
    Object.fromEntries(['for', 'news', 'mail', 'visit'].filter((key) => typeof raw[key] === 'string').map((key) => [key, String(raw[key]).slice(0, 12)])),
  head: () => seo({ title: `We have it: ${shelter.name}`, noindex: true }),
  component: Thanks
});

/** Where a request lands when this browser didn't send the first one. The
 * private link goes to the email address, never on the screen. */
function Thanks() {
  const { for: what, news, mail, visit } = Route.useSearch();
  const changed = news === 'changed' || what === 'shift';
  return (
    <Page wall>
      <section className='wall wrap' style={{ paddingTop: 'clamp(16px, 5vw, 70px)', paddingBottom: 'clamp(60px, 9vw, 130px)' }}>
        <h1 className='name' style={{ fontSize: 'clamp(3.2rem, 11vw, 10rem)', margin: '0 0 0.24em' }}>
          {what === 'shift' ? 'You’re on.' : 'We have it.'}
        </h1>
        <p className='lead' style={{ maxWidth: '34em' }}>
          {changed && what !== 'shift' && 'You had asked before, so we changed your first request instead of adding a new one. '}
          {visit === 'taken' && 'Somebody took that visit time a moment before you. Pick another with your private link. '}
          {mail === 'off'
            ? `The email with your private link didn’t go out. What you sent is saved. Call ${shelter.contact.phone}, and we’ll read the link to you.`
            : 'Your private link is in your email. It’s the only way back to what you sent, so nobody else can open it from here.'}
        </p>
        <Link className='btn' to={what === 'shift' ? '/volunteer' : '/animals'}>
          {what === 'shift' ? 'See the other shifts' : 'Back to the animals'}
        </Link>
      </section>
    </Page>
  );
}
