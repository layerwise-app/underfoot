import { createFileRoute, notFound } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { shelter } from '~/shelter.config';
import { FOSTER_FIELDS, readForm } from '~/domain/forms';
import { Question, SendForm } from '~/components/site/Form';
import { keep, tokenIn } from '~/components/site/keep';
import { Page } from '~/components/site/Shell';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/foster')({
  beforeLoad: () => {
    if (!shelter.parts.foster) throw notFound();
  },
  head: () =>
    seo({
      title: `Foster an animal for 2 weeks or more: ${shelter.name}`,
      description: 'Give 1 animal a couch for a while. We pay for food, medicine, and the vet. You pay in socks.',
      path: '/foster'
    }),
  component: Foster
});

function Foster() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => setToken(keep.read<string>('foster')), []);
  return (
    <Page wall>
      <section className='wall wrap' style={{ paddingTop: 'clamp(16px, 4vw, 56px)', paddingBottom: 'clamp(36px, 5vw, 70px)' }}>
        <h1 className='name' style={{ fontSize: 'clamp(3.2rem, 11.4vw, 11rem)', margin: '0 0 0.24em' }}>
          Lend a couch.
        </h1>
        <p className='lead' style={{ maxWidth: '34em', margin: 0 }}>
          Some animals need to be somewhere quieter than a feed store: after surgery, with kittens, or because they’re 13 and the concrete is cold. You keep them for 2 weeks or more. Then they come back, or you call us and say you can’t give them back. It happens. We keep the papers ready.
        </p>
      </section>
      <div className='photo-wide'>
        <img
          src='/scene/foster-1280.webp'
          srcSet='/scene/foster-640.webp 640w, /scene/foster-1280.webp 1280w, /scene/foster-1920.webp 1920w'
          sizes='100vw'
          alt='Somebody in a yellow knit cap sits on a couch in the sun, with a big brown dog half on their lap.'
          loading='lazy'
          style={{ height: 'clamp(260px, 52vw, 720px)', objectFit: 'cover' }}
        />
      </div>
      <section className='band wrap split'>
        <div>
          <h2 className='mid name'>We bring</h2>
          <ul className='rows'>
            {['Food, bowls, and a bed', 'All medicine, and every vet bill', 'A crate or a litter box, washed', 'A phone number that somebody answers at 2 AM'].map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className='mid name'>You bring</h2>
          <ul className='rows'>
            {['A room with a door', '20 minutes, 3 times a day', 'A photo now and then, for this site', 'The ability to say goodbye, or not'].map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </section>
      <section className='wrap' style={{ paddingBottom: 'clamp(56px, 8vw, 110px)' }} id='offer'>
        <h2 className='big'>Offer a place</h2>
        <SendForm what='foster' check={(form) => readForm(FOSTER_FIELDS, Object.fromEntries(form)).problems} onSent={(to) => tokenIn(to) && keep.write('foster', tokenIn(to))}>
          {({ busy, problems }) => (
            <>
              {token && <input type='hidden' name='token' value={token} />}
              {FOSTER_FIELDS.map((field) => (
                <Question key={field.name} field={field} problem={problems[field.name]} />
              ))}
              <p className='why'>Only our staff reads this. {shelter.limits.deleteDetailsAfterDays} days after it’s closed, your details are deleted.</p>
              <button className='btn btn-poppy' disabled={busy}>
                {busy ? 'Sending…' : 'Send the offer'}
              </button>
            </>
          )}
        </SendForm>
      </section>
    </Page>
  );
}
