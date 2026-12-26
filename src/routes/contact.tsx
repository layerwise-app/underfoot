import { createFileRoute, Link } from '@tanstack/react-router';
import type { CSSProperties } from 'react';
import { shelter } from '~/shelter.config';
import { Page } from '~/components/site/Shell';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/contact')({
  head: () =>
    seo({
      title: `Contact and the people who work here: ${shelter.name}`,
      description: `Call ${shelter.contact.phone} or write to ${shelter.contact.email}. 5 people and a goat work here.`,
      path: '/contact'
    }),
  component: Contact
});

const ANSWERS = [
  { ask: 'I found an animal.', text: 'Call us, then Tulsa Animal Services. Keep it somewhere closed and quiet, and take a photo of where you found it. Most lost dogs live within 1 mile.' },
  { ask: 'I can’t keep my animal.', text: 'Call. Nobody here will give you a speech. Often it’s food, a vet bill, or a landlord, and we can help with that part.' },
  { ask: 'I adopted from you and it’s day 3.', text: 'Yes. Day 3. Call, and ask for Renee.' }
];

function Contact() {
  const { contact, staff } = shelter;
  return (
    <Page wall>
      <section className='wall wrap' style={{ paddingTop: 'clamp(16px, 4vw, 56px)', paddingBottom: 'clamp(40px, 6vw, 80px)' }}>
        <h1 className='name' style={{ fontSize: 'clamp(3rem, 10vw, 9.6rem)', margin: '0 0 0.24em' }}>
          Somebody picks up.
        </h1>
        <p className='lead' style={{ margin: 0, maxWidth: '32em' }}>
          <a className='link' href={`tel:${contact.phone.replace(/\D/g, '')}`}>
            <strong>{contact.phone}</strong>
          </a>{' '}
          during opening hours. There may be barking. Or write to{' '}
          <a className='link' href={`mailto:${contact.email}`}>
            <strong>{contact.email}</strong>
          </a>
          , and you’ll hear back within 1 day.
        </p>
      </section>
      <section className='band wrap'>
        <h2 className='big'>Before you call</h2>
        <dl className='with is-asked'>
          {ANSWERS.map((item) => (
            <div key={item.ask}>
              <dt>{item.ask}</dt>
              <dd>{item.text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className='wall' style={{ paddingTop: 'clamp(50px, 6vw, 90px)', paddingBottom: 50 }}>
        <div className='wrap'>
          <h2 className='big' style={{ marginBottom: 30 }}>
            5 people and a goat
          </h2>
        </div>
        <ul className='crew'>
          {staff.map((person) => (
            <li key={person.name} style={{ '--r': person.ratio } as CSSProperties}>
              <div className='crew-stand'>
                <img src={person.photo} alt={person.alt} width={Math.round(person.ratio * 600)} height={600} loading='lazy' />
              </div>
              <div className='crew-say'>
                <h3 className='name mid' style={{ margin: 0 }}>
                  {person.name}
                </h3>
                <p>
                  <strong>{person.job}.</strong>
                </p>
                <p>{person.line}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className='wrap' style={{ margin: 0 }}>
          The goat is{' '}
          <Link className='link' to='/animals/$slug' params={{ slug: 'linda' }}>
            Mayor Linda
          </Link>
          . She does not take calls.
        </p>
      </section>
    </Page>
  );
}
