import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { shelter } from '~/shelter.config';
import { ageLabel } from '~/domain/dates';
import { ADOPT_STEPS, readForm, TRAP } from '~/domain/forms';
import { Question, SendForm, Slots, type Problems } from '~/components/site/Form';
import { keep, tokenIn } from '~/components/site/keep';
import { standing } from '~/components/site/pics';
import { Page, TopLine } from '~/components/site/Shell';
import { getApply } from '~/lib/api/public.functions';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/adopt/$slug')({
  loader: async ({ params }) => {
    const found = await getApply({ data: { slug: params.slug } });
    if (!found) throw notFound();
    return found;
  },
  head: ({ loaderData }) => seo({ title: `Ask for ${loaderData?.animal.name ?? 'an animal'}: ${shelter.name}`, noindex: true }),
  component: Apply
});

const STEPS = [...ADOPT_STEPS.map(({ id, title }) => ({ id, title })), { id: 'visit', title: 'Visit' }];
/** Used again when somebody asks for a 2nd animal. */
const ABOUT_ME = ['name', 'email', 'phone', 'street', 'city', 'zip', 'home', 'people', 'pets', 'away', 'past'];

function Apply() {
  const { animal, slots } = Route.useLoaderData();
  const [step, setStep] = useState(0);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [version, setVersion] = useState(0);
  const [wrong, setWrong] = useState<Problems>({});
  const [kept, setKept] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const draft = `apply.${animal.slug}`;
  const pic = standing({ ...animal, photo: animal.photos[0] });

  useEffect(() => {
    const token = keep.read<string>(`request.${animal.slug}`);
    const mine = keep.read<Record<string, string>>(draft) ?? keep.read<Record<string, string>>('me');
    if (mine || token) {
      setSaved({ ...mine, ...(token ? { token } : {}) });
      setVersion((n) => n + 1);
      if (mine) setKept(true);
    }
  }, [animal.slug, draft]);

  const values = useCallback(() => {
    const form = box.current?.querySelector('form');
    return form ? (Object.fromEntries([...new FormData(form)].filter(([key]) => key !== TRAP && key !== 'slug')) as Record<string, string>) : {};
  }, []);
  const save = () => {
    const all = values();
    setKept(keep.write(draft, { ...all, token: undefined }));
    keep.write('me', Object.fromEntries(Object.entries(all).filter(([key]) => ABOUT_ME.includes(key))));
  };
  const goTo = (next: number) => {
    setStep(next);
    requestAnimationFrame(() => {
      const el = document.getElementById(`step-${STEPS[next]!.id}`);
      el?.focus({ preventScroll: true });
      box.current?.scrollIntoView({ block: 'start' });
    });
  };
  const forward = () => {
    const { problems } = readForm(ADOPT_STEPS[step]!.fields, values());
    setWrong(problems);
    const first = Object.keys(problems)[0];
    if (first) return document.getElementById(`f-${first}`)?.focus();
    goTo(step + 1);
  };
  const stepOf = (name: string) => ADOPT_STEPS.findIndex((item) => item.fields.some((field) => field.name === name));

  if (animal.status === 'adopted' || animal.resident)
    return (
      <Page wall>
        <section className='wall wrap' style={{ paddingBottom: 80, paddingTop: 40 }}>
          <h1 className='name' style={{ fontSize: 'clamp(3rem, 9vw, 8rem)', margin: '0 0 0.24em' }}>
            {animal.resident ? 'Not that one.' : 'Too late, luckily.'}
          </h1>
          <p className='lead'>{animal.resident ? `${animal.name} works here.` : `${animal.name} went home. ${animal.wentTo}`}</p>
          <Link className='btn' to='/animals'>
            See who is still here
          </Link>
        </section>
      </Page>
    );

  return (
    <Page top={false} act={<span />}>
      <section className='wall apply-head'>
        <TopLine open={`Stuck? ${shelter.contact.phone}`} />
        <div className='wrap apply-who'>
          <div>
            <h1 className='name'>Ask for {animal.name}</h1>
            <p>
              {animal.breed}, {ageLabel(animal.bornOn, Route.useLoaderData().today)}.{' '}
              {animal.feeDollars ? `The fee is $${animal.feeDollars}, and you pay it when you leave together.` : 'There is no fee.'}
            </p>
          </div>
          {pic && <img src={pic.src} alt={pic.alt} width={Math.round(pic.ratio * 200)} height={200} />}
        </div>
      </section>
      <div className='band wrap' ref={box} style={{ paddingTop: 44, scrollMarginTop: 0 }}>
        <ol className='steps needs-js' style={{ '--done': step / (STEPS.length - 1) } as CSSProperties}>
          {STEPS.map((item, i) => (
            <li key={item.id} data-state={i < step ? 'done' : i === step ? 'now' : 'next'} aria-current={i === step ? 'step' : undefined}>
              {item.title}
            </li>
          ))}
        </ol>
        <SendForm
          key={version}
          what='adopt'
          check={(form) => readForm(ADOPT_STEPS.flatMap((item) => item.fields), Object.fromEntries(form)).problems}
          onProblems={(problems) => {
            setWrong(problems);
            const first = Object.keys(problems).map(stepOf).filter((i) => i >= 0).sort()[0];
            if (first !== undefined) setStep(first);
          }}
          onSent={(to) => {
            keep.drop(draft);
            const token = tokenIn(to);
            if (token) keep.write(`request.${animal.slug}`, token);
          }}
        >
          {({ busy, problems }) => (
            <div onInput={save} onKeyDown={(event) => {
              // Enter goes to the next step, not to the end.
              if (event.key === 'Enter' && event.target instanceof HTMLInputElement && step < STEPS.length - 1) {
                event.preventDefault();
                forward();
              }
            }}>
              <input type='hidden' name='slug' value={animal.slug} />
              {saved.token && <input type='hidden' name='token' value={saved.token} />}
              {ADOPT_STEPS.map((item, i) => (
                <div key={item.id} id={`step-${item.id}`} className='form-step' data-now={i === step || undefined} tabIndex={-1} style={{ outline: 'none' }} role='group' aria-label={item.title}>
                  <h2 className='name mid'>{item.title === 'The 2 of you' && animal.count > 1 ? 'The 3 of you' : item.title}</h2>
                  {item.fields.map((field) => (
                    <Question key={field.name} field={field} value={saved[field.name]} problem={{ ...problems, ...wrong }[field.name]} />
                  ))}
                  <p className='needs-js step-go'>
                    {i > 0 && (
                      <button type='button' className='btn btn-line' onClick={() => goTo(i - 1)}>
                        Back
                      </button>
                    )}
                    <button type='button' className='btn' onClick={forward}>
                      Next: {STEPS[i + 1]!.title.toLowerCase()}
                    </button>
                  </p>
                </div>
              ))}
              <div id='step-visit' className='form-step' data-now={step === STEPS.length - 1 || undefined} tabIndex={-1} style={{ outline: 'none' }} role='group' aria-label='Visit'>
                <h2 className='name mid'>Come and meet</h2>
                <Slots slots={slots} chosen={saved.slot} problem={problems.slot} />
                <p className='why'>
                  Only our staff reads this. {shelter.limits.deleteDetailsAfterDays} days after we answer, your name, address, and answers are deleted.
                </p>
                <p className='step-go'>
                  <button type='button' className='btn btn-line needs-js' onClick={() => goTo(step - 1)}>
                    Back
                  </button>
                  <button className='btn btn-poppy' disabled={busy}>
                    {busy ? 'Sending…' : `Send it to ${shelter.name}`}
                  </button>
                </p>
              </div>
              <p className='why needs-js' role='status'>
                {kept && (
                  <>
                    Saved in this browser, and nowhere else.{' '}
                    <button
                      type='button'
                      className='link as-text'
                      onClick={() => {
                        keep.drop(draft);
                        keep.drop('me');
                        setSaved(saved.token ? { token: saved.token } : {});
                        setKept(false);
                        setWrong({});
                        setVersion((n) => n + 1);
                        goTo(0);
                      }}
                    >
                      Empty the form
                    </button>
                  </>
                )}
              </p>
            </div>
          )}
        </SendForm>
      </div>
    </Page>
  );
}
