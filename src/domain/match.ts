import type { PublicAnimal } from './types';

/** "Who is it for": 5 questions, plain rules, no AI. */

export const QUESTIONS = [
  {
    key: 'who',
    ask: 'Who lives at your place?',
    answers: [
      { value: 'adults', label: 'Grown-ups only' },
      { value: 'big', label: 'Kids, 8 and up' },
      { value: 'mid', label: 'Kids, 5 to 7' },
      { value: 'little', label: 'Kids under 5' }
    ]
  },
  {
    key: 'pets',
    ask: 'Who else there has fur?',
    answers: [
      { value: 'none', label: 'Nobody' },
      { value: 'dog', label: 'A dog' },
      { value: 'cat', label: 'A cat' },
      { value: 'both', label: 'Dogs and cats' }
    ]
  },
  {
    key: 'away',
    ask: 'On a normal day, how long is nobody home?',
    answers: [
      { value: 'h3', label: 'Up to 3 hours' },
      { value: 'h6', label: 'About 6 hours' },
      { value: 'h9', label: 'About 9 hours' }
    ]
  },
  {
    key: 'out',
    ask: 'What is outside your door?',
    answers: [
      { value: 'yard', label: 'A fenced yard' },
      { value: 'walk', label: 'A street to walk' },
      { value: 'stairs', label: 'Stairs, then a street' }
    ]
  },
  {
    key: 'eve',
    ask: 'It’s 7 PM. Where are you?',
    answers: [
      { value: 'run', label: 'Out, moving' },
      { value: 'stroll', label: 'Around the block' },
      { value: 'couch', label: 'On the couch' }
    ]
  }
] as const;

export type QuestionKey = (typeof QUESTIONS)[number]['key'];
export type Answers = Partial<Record<QuestionKey, string>>;

export function readAnswers(source: Record<string, unknown>): Answers {
  const answers: Answers = {};
  for (const { key, answers: options } of QUESTIONS) {
    const value = String(source[key] ?? '');
    if (options.some((option) => option.value === value)) answers[key] = value;
  }
  return answers;
}

type Verdict = { points: number; why: string };
type Matchable = Pick<
  PublicAnimal,
  'name' | 'count' | 'species' | 'fit' | 'energy' | 'aloneHours' | 'resident' | 'status' | 'sex' | 'shoulderIn'
>;

export type Match = {
  score: number;
  /** `fits`: nothing speaks against it. `talk`: worth asking. `no`: a real problem. */
  verdict: 'fits' | 'talk' | 'no' | 'open';
  why: string[];
};

const KID_AGE: Record<string, number> = { big: 8, mid: 5, little: 0 };

function judgeKids(animal: Matchable, answer: string): Verdict {
  const { kidsFrom, kidsWhy } = animal.fit;
  if (answer === 'adults')
    return kidsFrom === null
      ? { points: 3, why: 'Needs a home with no children. Yours is that.' }
      : { points: 1, why: 'Happy with grown-ups.' };
  const youngest = KID_AGE[answer] ?? 0;
  if (kidsFrom === null) return { points: -10, why: kidsWhy };
  if (kidsFrom > youngest)
    return { points: -6, why: `Kids from ${kidsFrom} up. ${kidsWhy}` };
  return { points: 3, why: kidsWhy };
}

function judgePets(animal: Matchable, answer: string): Verdict {
  const { dogs, cats, dogsWhy, catsWhy } = animal.fit;
  if (answer === 'none')
    return dogs === 'no' && cats === 'no'
      ? { points: 3, why: 'Wants to be the only animal. Here, that works.' }
      : { points: 1, why: 'Fine as the only animal.' };
  const asked = [
    ...(answer === 'dog' || answer === 'both' ? [[dogs, dogsWhy] as const] : []),
    ...(answer === 'cat' || answer === 'both' ? [[cats, catsWhy] as const] : [])
  ];
  const no = asked.find(([value]) => value === 'no');
  if (no) return { points: -6, why: no[1] };
  const ask = asked.find(([value]) => value === 'ask');
  if (ask) return { points: 0, why: ask[1] };
  return { points: 3, why: asked[0]![1] };
}

function judgeAway(animal: Matchable, answer: string): Verdict {
  const hours = Number(answer.slice(1));
  if (hours <= animal.aloneHours)
    return {
      points: hours >= 6 ? 3 : 1,
      why: `Does ${animal.aloneHours} hours alone. You need ${hours}.`
    };
  const gap = hours - animal.aloneHours;
  return {
    points: gap >= 3 ? -5 : -2,
    why: `Does ${animal.aloneHours} hours alone. You’re gone about ${hours}, so somebody has to come by.`
  };
}

function judgeOut(animal: Matchable, answer: string): Verdict {
  const { yard } = animal.fit;
  if (animal.species === 'cat' || animal.species === 'rabbit')
    return { points: 1, why: 'Lives indoors. No yard needed.' };
  if (answer === 'yard')
    return yard === 'needed'
      ? { points: 3, why: 'Needs a fenced yard, and you have it.' }
      : { points: 1, why: 'Will use the yard. Could live without it.' };
  if (yard === 'needed')
    return { points: -5, why: 'Needs a fenced yard to run in.' };
  if (answer === 'stairs')
    return animal.shoulderIn > 0 && animal.shoulderIn <= 12
      ? { points: 3, why: 'Small enough to carry up the stairs.' }
      : { points: 0, why: 'Ask us about stairs before you fall in love.' };
  return { points: 2, why: 'Fine with walks and no yard.' };
}

function judgeEvening(animal: Matchable, answer: string): Verdict {
  const wanted = { run: 3, stroll: 2, couch: 1 }[answer] ?? 2;
  const gap = animal.energy - wanted;
  if (animal.species === 'rabbit' || animal.species === 'cat') {
    if (answer === 'run')
      return { points: 0, why: 'Won’t run with you. Will be there after.' };
    return gap > 1
      ? { points: 0, why: 'Will use the couch as a racetrack first.' }
      : { points: 2, why: 'Good at evenings.' };
  }
  if (gap === 0)
    return {
      points: 3,
      why: {
        1: 'Already on the couch.',
        2: 'Once around the block is about right.',
        3: 'Wants to go out and move. So do you.'
      }[animal.energy as 1 | 2 | 3]
    };
  if (gap >= 2)
    return { points: -4, why: 'Needs hours of running. A couch won’t do it.' };
  if (gap === 1)
    return { points: 0, why: 'Will want a bit more walking than that.' };
  if (gap <= -2)
    return { points: -1, why: 'Can’t keep up with a runner. Won’t try.' };
  return { points: 1, why: 'Will come along, then nap.' };
}

export function match(animal: Matchable, answers: Answers): Match {
  const verdicts: Verdict[] = [];
  if (answers.who) verdicts.push(judgeKids(animal, answers.who));
  if (answers.pets) verdicts.push(judgePets(animal, answers.pets));
  if (answers.away) verdicts.push(judgeAway(animal, answers.away));
  if (answers.out) verdicts.push(judgeOut(animal, answers.out));
  if (answers.eve) verdicts.push(judgeEvening(animal, answers.eve));

  if (animal.resident)
    return { score: -100, verdict: 'open', why: ['Works here. Not up for adoption.'] };
  if (verdicts.length === 0) return { score: 0, verdict: 'open', why: [] };

  const score = verdicts.reduce((sum, item) => sum + item.points, 0);
  const against = verdicts
    .filter((item) => item.points < 0)
    .sort((a, b) => a.points - b.points);
  const unsure = verdicts.filter((item) => item.points === 0);
  const for_ = verdicts
    .filter((item) => item.points > 0)
    .sort((a, b) => b.points - a.points);
  if (against.some((item) => item.points <= -4))
    return { score, verdict: 'no', why: against.slice(0, 2).map((item) => item.why) };
  if (against.length > 0 || unsure.length > 0)
    return {
      score,
      verdict: 'talk',
      why: [...against, ...unsure, ...for_].slice(0, 2).map((item) => item.why)
    };
  return { score, verdict: 'fits', why: for_.slice(0, 2).map((item) => item.why) };
}

const RANK: Record<Match['verdict'], number> = { fits: 3, talk: 2, no: 1, open: 0 };
const READY: Record<string, number> = { available: 2, foster: 2, hold: 1, notready: 1, adopted: 0 };

/** Everybody stays. The animals who fit move to the front. */
export function rank<T extends Matchable>(
  animals: T[],
  answers: Answers
): Array<{ animal: T; match: Match }> {
  const list = animals.map((animal, index) => ({ animal, index, match: match(animal, answers) }));
  if (Object.keys(answers).length > 0)
    list.sort(
      (a, b) =>
        RANK[b.match.verdict] - RANK[a.match.verdict] ||
        b.match.score - a.match.score ||
        READY[b.animal.status]! - READY[a.animal.status]! ||
        a.index - b.index
    );
  return list.map(({ animal, match: result }) => ({ animal, match: result }));
}
