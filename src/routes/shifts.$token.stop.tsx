import { createFileRoute, Link } from '@tanstack/react-router';
import { shelter } from '~/shelter.config';
import { SendForm } from '~/components/site/Form';
import { Page } from '~/components/site/Shell';
import { seo } from '~/utils/seo';

/** The link in every shift email. Opening it changes nothing, because mail
 * programs open links by themselves. The button does. */
export const Route = createFileRoute('/shifts/$token/stop')({
  head: () => {
    const tags = seo({ title: `Stop shift emails: ${shelter.name}`, noindex: true });
    return { ...tags, meta: [...tags.meta, { name: 'referrer', content: 'no-referrer' }] };
  },
  component: Stop
});

function Stop() {
  const { token } = Route.useParams();
  return (
    <Page wall>
      <section className='wall wrap' style={{ paddingTop: 'clamp(16px, 5vw, 70px)', paddingBottom: 'clamp(60px, 9vw, 130px)' }}>
        <h1 className='name' style={{ fontSize: 'clamp(3rem, 10vw, 9rem)', margin: '0 0 0.24em' }}>
          Fewer emails?
        </h1>
        <p className='lead' style={{ maxWidth: '32em' }}>
          We’ll stop writing to you about shifts. The shifts you have stay yours, so please still come, or cancel them.
        </p>
        <SendForm what='emails'>
          {({ busy }) => (
            <p style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: 0 }}>
              <input type='hidden' name='token' value={token} />
              <input type='hidden' name='on' value='0' />
              <button className='btn' disabled={busy}>
                Stop the emails
              </button>
              <Link className='btn btn-line' to='/shifts/$token' params={{ token }}>
                Keep them, show my shifts
              </Link>
            </p>
          )}
        </SendForm>
      </section>
    </Page>
  );
}
