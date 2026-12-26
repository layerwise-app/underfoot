import { QUESTIONS, type Answers, type QuestionKey } from '~/domain/match';

/** 5 questions, 1 tap each. A plain form when there is no JavaScript. */
export function Questions({ answers, onAnswer }: { answers: Answers; onAnswer: (key: QuestionKey, value: string) => void }) {
  return (
    <div className='ask'>
      {QUESTIONS.map(({ key, ask, answers: options }) => (
        <fieldset key={key}>
          <legend>{ask}</legend>
          <div className='taps'>
            {options.map((option) => (
              <label className='tap' key={option.value}>
                <input type='radio' name={key} value={option.value} checked={answers[key] === option.value} onChange={() => onAnswer(key, option.value)} />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
