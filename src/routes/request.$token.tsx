import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { shelter } from '~/shelter.config';
import { dayOf, slotLabel } from '~/domain/dates';
import { ADOPT_STEPS, FOSTER_FIELDS } from '~/domain/forms';
import { News, SendForm, Slots } from '~/components/site/Form';
import { Page } from '~/components/site/Shell';
import { getRequestPage } from '~/lib/api/public.functions';
import { seo } from '~/utils/seo';

type Search = { news?: string; mail?: string; visit?: string };
export const Route = createFileRoute('/request/$token')({
  validateSearch: (raw: Record<string, unknown>): Search =>
    Object.fromEntries(['news', 'mail', 'visit'].filter((key) => typeof raw[key] === 'string').map((key) => [key, String(raw[key]).slice(0, 12)])),
  loader: ({ params }) => getRequestPage({ data: { token: params.token } }),
  // No name, no animal: this title can end up in a link preview.
  head: () => {
    const tags = seo({ title: `Your request: ${shelter.name}`, noindex: true });
    return { ...tags, meta: [...tags.meta, { name: 'referrer', content: 'no-referrer' }] };
  },
  component: RequestPage
});

const NEWS: Record<string, string> = {
  created: 'Sent. This page is your private link.',
  changed: 'Changed. The first request now says what you just sent.',
  visit: 'Your visit is set.',
  novisit: 'Your visit is cancelled.',
  withdrawn: 'You took your request back. Thanks for telling us.'
};
const STATUS: Record<string, { big: string; text: string }> = {
  new: { big: 'We have it.', text: 'A person will read this within 3 days. Not a program.' },
  reading: { big: 'Being read.', text: 'Somebody has it open and made a note. You’ll hear from us soon.' },
  yes: { big: 'It’s a yes.', text: 'Read the letter below. The next step is in there.' },
  no: { big: 'Not this time.', text: 'The reason is in the letter below. A person wrote it and read it before it went out.' },
  home: { big: 'Went home.', text: 'With you. Call us on day 3.' },
  withdrawn: { big: 'Taken back.', text: 'You closed this request. If you change your mind, just ask again.' }
};

function RequestPage() {
  const data = Route.useLoaderData();
  const { news, mail, visit } = Route.useSearch();
  const [sure, setSure] = useState(false);
  const [scripted, setScripted] = useState(false);
  useEffect(() => setScripted(true), []);
  const { token } = Route.useParams();
  if (!data)
    return (
      <Page wall>
        <section className='wall wrap' style={{ paddingTop: 40, paddingBottom: 90 }}>
          <h1 className='name' style={{ fontSize: 'clamp(3rem, 9vw, 8rem)', margin: '0 0 0.24em' }}>
            Wrong key.
          </h1>
          <p className='lead' style={{ maxWidth: '32em' }}>
            This link doesn’t open a request. Check that you copied all of it, or call <span className='tel'>{shelter.contact.phone}</span>.
          </p>
        </section>
      </Page>
    );
  const { request, slots } = data;
  const state = STATUS[request.status] ?? STATUS.new!;
  const fields = request.type === 'adopt' ? ADOPT_STEPS.flatMap((step) => step.fields) : FOSTER_FIELDS;
  const said = fields.filter((field) => request.answers[field.name]).map((field) => ({ label: field.label, text: field.options?.find((option) => option.value === request.answers[field.name])?.label ?? request.answers[field.name]! }));
  return (
    <Page wall>
      <section className='wall wrap' style={{ paddingTop: 'clamp(16px, 3vw, 44px)', paddingBottom: 'clamp(40px, 5vw, 70px)' }}>
        <News text={news ? NEWS[news] : undefined} mail={mail} visit={visit} />
        <p className='lead' style={{ margin: '0 0 10px' }}>
          {request.type === 'adopt' ? `You asked for ${request.animal!.name}` : 'You offered to foster'} on {dayOf(request.sentAt)}.
        </p>
        <h1 className='name' style={{ fontSize: 'clamp(3.2rem, 11vw, 10rem)', margin: '0 0 0.24em' }}>
          {state.big}
        </h1>
        <p className='lead' style={{ maxWidth: '32em', margin: 0 }}>
          {state.text}
        </p>
      </section>
      {request.answer && (
        <section className='band wrap'>
          <h2 className='big'>The letter</h2>
          <div className='letter'>
            {request.answer.split(/\n\s*\n/).map((part, i) => (
              <p key={i}>{part}</p>
            ))}
          </div>
        </section>
      )}
      {request.type === 'adopt' && !request.closed && (
        <section className='band wrap' id='visit'>
          <h2 className='big'>{request.slot ? 'Your visit' : 'Come and meet'}</h2>
          {request.slot && (
            <p className='lead'>
              <strong>{slotLabel(request.slot)}.</strong> {shelter.contact.street}. Ask for {request.animal!.name} at the front.
            </p>
          )}
          <details className='fold' open={!request.slot || visit === 'taken' || undefined}>
            <summary>{request.slot ? 'Move or cancel the visit' : 'Free times'}</summary>
            <SendForm what='visit' key={request.slot ?? 'none'}>
              {({ busy, problems }) => (
                <>
                  <input type='hidden' name='token' value={token} />
                  <Slots slots={slots} chosen={request.slot} optional={false} problem={problems.slot} />
                  <button className='btn' disabled={busy || slots.length === 0}>
                    {busy ? 'Saving…' : request.slot ? 'Move it' : 'Book this time'}
                  </button>
                </>
              )}
            </SendForm>
            {request.slot && (
              <SendForm what='visit' className='form is-small'>
                {({ busy }) => (
                  <>
                    <input type='hidden' name='token' value={token} />
                    <input type='hidden' name='slot' value='' />
                    <button className='btn btn-line' disabled={busy}>
                      Cancel the visit
                    </button>
                  </>
                )}
              </SendForm>
            )}
          </details>
        </section>
      )}
      <section className='wrap' style={{ paddingBottom: 'clamp(56px, 8vw, 100px)', paddingTop: request.answer || (request.type === 'adopt' && !request.closed) ? 0 : 'clamp(56px, 8vw, 100px)' }}>
        <h2 className='big'>What you sent</h2>
        {request.scrubbed ? (
          <p className='lead'>Deleted. We remove names, addresses, and answers {shelter.limits.deleteDetailsAfterDays} days after a request is closed.</p>
        ) : (
          <dl className='with is-asked'>
            {[
              { label: 'You', text: [request.name, request.email, request.phone, request.address].filter(Boolean).join('\n') },
              ...said
            ].map((row) => (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd style={{ whiteSpace: 'pre-line' }}>{row.text}</dd>
              </div>
            ))}
          </dl>
        )}
        {!request.closed && (
          <>
            <p style={{ marginTop: 26 }}>
              Something wrong?{' '}
              {request.animal ? (
                <Link className='link' to='/adopt/$slug' params={{ slug: request.animal.slug }}>
                  Send the form again
                </Link>
              ) : (
                <Link className='link' to='/foster' hash='offer'>
                  Send the form again
                </Link>
              )}{' '}
              with the same email address, and it changes this one.
            </p>
            <SendForm what='withdraw' className='form is-small'>
              {({ busy }) =>
                scripted && !sure ? (
                  <button type='button' className='btn btn-line' onClick={() => setSure(true)}>
                    Take my request back
                  </button>
                ) : (
                  <>
                    <input type='hidden' name='token' value={token} />
                    <p>This closes it, and frees the visit time for somebody else.</p>
                    <button className='btn' disabled={busy}>
                      {busy ? 'Closing…' : 'Yes, take it back'}
                    </button>
                  </>
                )
              }
            </SendForm>
          </>
        )}
        <p className='quiet' style={{ marginTop: 30 }}>
          Everybody who has the address of this page can read it, so keep it to yourself.
        </p>
      </section>
    </Page>
  );
}
