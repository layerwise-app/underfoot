import { createFileRoute, Link } from '@tanstack/react-router';
import { shelter } from '~/shelter.config';
import { Page } from '~/components/site/Shell';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/adopt/')({
  head: () =>
    seo({
      title: `How adopting works: ${shelter.name}`,
      description: 'What happens, how long it takes, and what it costs, with the parts other people leave out. Fees from $0 to $250.',
      path: '/adopt'
    }),
  component: Adopt
});

const STEPS = [
  { when: 'Today, 8 minutes', what: 'You ask', text: 'Pick an animal and fill in the form. It has 5 short steps, it saves as you go, and every question says why it’s there. You get a private link to follow it.' },
  { when: 'Within 3 days', what: 'A person reads it', text: 'Not a program. If something doesn’t fit, we say what it is, and most of the time we know another animal who does fit.' },
  { when: '30 minutes', what: 'You meet', text: 'You sit on the floor. The animal decides what happens next. Bring everybody who lives with you, and bring your dog if you have one.' },
  { when: '1 to 3 days', what: 'You go home and think', text: 'We hold the animal for you, for free. No is a good answer if it’s no.' },
  { when: '45 minutes', what: 'Papers, then the car', text: 'You sign, you pay, we load. We’ll give you a bag of the food they already eat, so nobody has a bad stomach on night 1.' },
  { when: 'Day 3, day 14, day 60', what: 'We call', text: 'Day 3 is usually hard. It’s normal, and we know what to do about most of it. If it doesn’t work, they come back here, whenever that is. That’s in the papers.' }
];

function Adopt() {
  const { fees, included, notIncluded } = shelter.adopting;
  return (
    <Page wall>
      <section className='wall wrap' style={{ paddingTop: 'clamp(16px, 4vw, 56px)', paddingBottom: 'clamp(40px, 6vw, 90px)' }}>
        <h1 className='name' style={{ fontSize: 'clamp(3.2rem, 11.4vw, 11rem)', margin: '0 0 0.24em' }}>
          About 1 week.
        </h1>
        <p className='lead' style={{ maxWidth: '33em', margin: 0 }}>
          That’s how long adopting takes here, from the form to the car. Sometimes it takes longer, because somebody has a landlord. Here is all of it, with the prices.
        </p>
      </section>
      <section className='band wrap'>
        <ol className='path'>
          {STEPS.map((step) => (
            <li key={step.what}>
              <span className='path-when'>{step.when}</span>
              <div>
                <h2 className='mid name'>{step.what}</h2>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className='wall band wrap'>
        <h2 className='big'>What it costs</h2>
        <ul className='rows is-fees'>
          {fees.map((row) => (
            <li key={row.who}>
              <span>
                <strong>{row.who}</strong>
                <br />
                {row.note}
              </span>
              <b className='name'>{row.fee}</b>
            </li>
          ))}
        </ul>
        <p style={{ maxWidth: '40em', marginTop: 26 }}>
          An average dog costs us $410 before it leaves. The fee covers about 1 third. If the fee is the only thing in the way, say so. We have ways.
        </p>
      </section>
      <section className='band wrap split'>
        <div>
          <h2 className='mid name'>In the fee</h2>
          <ul className='rows'>
            {included.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className='mid name'>Not in the fee</h2>
          <ul className='rows'>
            {notIncluded.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </section>
      <section className='wrap' style={{ paddingBottom: 'clamp(56px, 8vw, 110px)' }}>
        <h2 className='big'>We say no sometimes</h2>
        <p className='lead' style={{ maxWidth: '34em' }}>
          About 1 in 5 times. Almost always it’s the wrong animal, not the wrong person. You’ll hear the real reason, in a letter that somebody wrote and read. We don’t check your income, your furniture, or how old your car is.
        </p>
        <Link className='btn btn-poppy' to='/animals'>
          Pick somebody
        </Link>
      </section>
    </Page>
  );
}
