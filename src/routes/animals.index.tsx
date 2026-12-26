import { createFileRoute, Link } from '@tanstack/react-router';
import { useRef } from 'react';
import { plural } from '~/domain/dates';
import { rank, readAnswers, type Answers } from '~/domain/match';
import { Front } from '~/components/site/Front';
import { useFloor } from '~/components/site/going-home';
import { Questions } from '~/components/site/Questions';
import { Shelf } from '~/components/site/Shelf';
import { Page } from '~/components/site/Shell';
import { getFloor } from '~/lib/api/public.functions';
import { shelter } from '~/shelter.config';
import type { FloorAnimal } from '~/server/public';
import { seo } from '~/utils/seo';

const KINDS = [
  { value: 'dog', label: 'Dogs' },
  { value: 'cat', label: 'Cats' },
  { value: 'rabbit', label: 'Rabbits' },
  { value: 'goat', label: 'The goat' }
] as const;
const AGES = [
  { value: 'young', label: 'Under 2 years' },
  { value: 'grown', label: '2 to 8' },
  { value: 'old', label: '9 and up' }
] as const;
type Search = Answers & { kind?: string; age?: string; ready?: 'yes' };

export const Route = createFileRoute('/animals/')({
  validateSearch: (raw: Record<string, unknown>): Search => ({
    ...(KINDS.some((kind) => kind.value === raw.kind) ? { kind: String(raw.kind) } : {}),
    ...(AGES.some((age) => age.value === raw.age) ? { age: String(raw.age) } : {}),
    ...(String(raw.ready ?? '') === 'yes' ? { ready: 'yes' as const } : {}),
    ...readAnswers(raw)
  }),
  loader: () => getFloor(),
  head: () =>
    seo({
      title: `The animals at ${shelter.name}, Tulsa`,
      description: 'Dogs, cats, 3 rabbits, and a goat, all at their real size next to each other. Answer 5 questions and the ones who fit your home move to the front.',
      path: '/animals'
    }),
  component: Animals
});

const years = (animal: FloorAnimal, today: string) => (Date.parse(today) - Date.parse(animal.bornOn)) / 31_557_600_000;
const inAge = (age: string | undefined, value: number) => !age || (age === 'young' ? value < 2 : age === 'old' ? value >= 9 : value >= 2 && value < 9);

function Animals() {
  const { animals: first, today } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { animals } = useFloor(first);
  const questions = useRef<HTMLFormElement>(null);
  const answers = readAnswers(search);
  const asked = Object.keys(answers).length;
  const list = rank(
    animals.filter(
      (animal) =>
        (!search.kind || animal.species === search.kind) &&
        inAge(search.age, years(animal, today)) &&
        (!search.ready || animal.status === 'available' || animal.status === 'foster')
    ),
    answers
  );
  const fits = list.filter((item) => item.match.verdict === 'fits').length;
  const filtered = Boolean(search.kind || search.age || search.ready);
  const link = (label: string, change: Partial<Search>, on: boolean) => (
    <Link key={label} to='/animals' search={(old: Search) => ({ ...old, ...change })} data-on={on || undefined} activeOptions={{ exact: true }} resetScroll={false} viewTransition>
      {label}
      {on && <span className='sr'>, chosen</span>}
    </Link>
  );
  return (
    <Page>
      <section className='wrap' style={{ paddingTop: 'clamp(16px, 4vw, 56px)', paddingBottom: 30 }}>
        <h1 className='name' style={{ fontSize: 'clamp(3.4rem, 11vw, 10rem)', margin: '0 0 0.24em' }}>
          Everybody
        </h1>
        <details className='fold' open={asked > 0 || undefined}>
          <summary className='lead'>Who is it for? 5 questions, 1 tap each, no AI</summary>
          <form method='get' action='/animals' ref={questions} style={{ paddingTop: 14 }}>
            {(['kind', 'age', 'ready'] as const).map((key) => search[key] && <input key={key} type='hidden' name={key} value={search[key]} />)}
            <Questions
              answers={answers}
              onAnswer={(key, value) => void navigate({ search: (old) => ({ ...old, [key]: value }), replace: true, resetScroll: false })}
            />
            <p style={{ margin: '18px 0 0' }}>
              <button className='btn no-js'>Show me who fits</button>{' '}
              {asked > 0 && (
                <Link className='link' to='/animals' search={({ kind, age, ready }: Search) => ({ kind, age, ready })} resetScroll={false}>
                  Forget my answers
                </Link>
              )}
            </p>
          </form>
        </details>
      </section>
      <Front near={questions} ranked={list} asked={asked}>
        <Link to='/animals' search={(old: Search) => old} hash='list' className='link'>
          {asked > 0 ? 'See them all, and why' : 'See them all'}
        </Link>
      </Front>
      <section className='wall' id='list' aria-label='Animals'>
        <div className='wrap' style={{ paddingTop: 22 }}>
          <nav className='filters' aria-label='Filter'>
            <div>
            {link('All', { kind: undefined }, !search.kind)}
            {KINDS.map((kind) => link(kind.label, { kind: kind.value }, search.kind === kind.value))}
            </div>
            <div>
            {link('Any age', { age: undefined }, !search.age)}
            {AGES.map((age) => link(age.label, { age: age.value }, search.age === age.value))}
            </div>
            <div>
            {link('Ready to go now', { ready: search.ready ? undefined : 'yes' }, Boolean(search.ready))}
            </div>
          </nav>
          <p role='status' style={{ margin: '14px 0 0' }}>
            <strong>
              {asked > 0
                ? fits > 0
                  ? `${plural(fits, 'fits', 'fit')} your home. They’re at the front, and each one says why.`
                  : 'Nobody fits without a talk. The closest are at the front.'
                : `${plural(list.reduce((sum, { animal }) => sum + (animal.status === 'adopted' ? 0 : animal.count), 0), 'animal')}${list.length > 1 ? ', all at the same scale' : ''}.`}
            </strong>
          </p>
        </div>
        {list.length > 0 ? (
          <ul className='shelves'>
            {list.map(({ animal, match }) => (
              <Shelf key={animal.id} animal={animal} today={today} match={match} />
            ))}
          </ul>
        ) : (
          <div className='wrap band'>
            <p className='name' style={{ fontSize: 'clamp(2.4rem, 6vw, 5rem)', margin: '0 0 18px' }}>
              Nobody like that right now.
            </p>
            <p className='lead'>Somebody will be. It’s a shelter.</p>
            <Link className='btn' to='/animals' search={answers}>
              Show everybody
            </Link>
          </div>
        )}
        {filtered && list.length > 0 && (
          <p className='wrap' style={{ margin: 0, paddingBottom: 40 }}>
            <Link className='link' to='/animals' search={answers} resetScroll={false}>
              Show everybody
            </Link>
          </p>
        )}
      </section>
    </Page>
  );
}
