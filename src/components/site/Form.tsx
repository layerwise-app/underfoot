import { useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { shelter } from '~/shelter.config';
import { clock, fullDate } from '~/domain/dates';
import { TRAP, type Field } from '~/domain/forms';

export type Problems = Record<string, string>;

/** 1 question: what we ask, why we ask it, and what is wrong with the answer. */
export function Question({ field, problem, value }: { field: Field; problem?: string; value?: string }) {
  const id = `f-${field.name}`;
  const describe = `${id}-why${problem ? ` ${id}-problem` : ''}`;
  const why = (
    <p className='why' id={`${id}-why`}>
      {field.why}
      {field.optional ? ' You can skip this.' : ''}
    </p>
  );
  const wrong = problem ? (
    <p className='problem' id={`${id}-problem`}>
      {problem}
    </p>
  ) : null;
  if (field.type === 'choice')
    return (
      <fieldset className='field' id={id} aria-describedby={describe} tabIndex={-1}>
        <legend>{field.label}</legend>
        {why}
        <div className='taps'>
          {field.options!.map((option) => (
            <label className='tap' key={option.value}>
              <input type='radio' name={field.name} value={option.value} defaultChecked={value === option.value} required={!field.optional} />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        {wrong}
      </fieldset>
    );
  const shared = {
    id,
    name: field.name,
    className: 'input',
    defaultValue: value,
    maxLength: field.max,
    autoComplete: field.autoComplete ?? 'off',
    'aria-describedby': describe,
    'aria-invalid': problem ? true : undefined,
    required: !field.optional
  };
  return (
    <div className='field'>
      <label htmlFor={id}>{field.label}</label>
      {why}
      {field.type === 'textarea' ? <textarea {...shared} /> : <input {...shared} type={field.type} inputMode={field.inputMode} />}
      {wrong}
    </div>
  );
}

/** People don't see this field. Programs that fill in everything do. */
export const Trap = () => (
  <div className='trap' aria-hidden>
    <label>
      Leave this empty
      <input name={TRAP} tabIndex={-1} autoComplete='off' />
    </label>
  </div>
);

type Answer = { ok: true; to: string } | { ok: false; message: string; fields: Problems };

export async function post(what: string, form: FormData): Promise<Answer> {
  try {
    const response = await fetch(`/send/${what}`, { method: 'POST', body: form, headers: { Accept: 'application/json' } });
    return (await response.json()) as Answer;
  } catch {
    return { ok: false, message: 'No connection. Your answers are still here. Try again in a moment.', fields: {} };
  }
}

/** A form that works as a plain form, and stays on the page with JavaScript. */
export function SendForm({
  what,
  children,
  className = 'form',
  check,
  onProblems,
  onSent
}: {
  what: string;
  children: (state: { busy: boolean; problems: Problems }) => ReactNode;
  className?: string;
  /** Same rules as the server, so mistakes show up without a trip. */
  check?: (form: FormData) => Problems;
  onProblems?: (problems: Problems) => void;
  onSent?: (to: string) => void;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<Problems>({});
  const [message, setMessage] = useState('');
  const say = useRef<HTMLParagraphElement>(null);
  // Without JavaScript the browser's own checks do this job.
  const [scripted, setScripted] = useState(false);
  useEffect(() => setScripted(true), []);

  const fail = (text: string, fields: Problems) => {
    setMessage(text);
    setProblems(fields);
    onProblems?.(fields);
    requestAnimationFrame(() => {
      const first = Object.keys(fields)[0];
      const el = first ? document.getElementById(`f-${first}`) : null;
      (el ?? say.current)?.focus();
    });
  };
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const wrong = check?.(data) ?? {};
    if (Object.keys(wrong).length > 0) return fail('A few answers are missing. They’re marked in red.', wrong);
    setBusy(true);
    const answer = await post(what, data);
    setBusy(false);
    if (!answer.ok) return fail(answer.message, answer.fields);
    setMessage('');
    setProblems({});
    onSent?.(answer.to);
    await navigate({ href: answer.to });
    // The answer often leads back to the same page, which keeps its old data.
    await router.invalidate();
  };
  return (
    <form method='post' action={`/send/${what}`} className={className} onSubmit={send} noValidate={scripted}>
      <Trap />
      {children({ busy, problems })}
      <p className='problem' role='alert' ref={say} tabIndex={-1} style={{ outline: 'none', minHeight: message ? undefined : 0 }}>
        {message}
      </p>
    </form>
  );
}

/** Free visit times from the real opening hours, by day. */
export function Slots({ slots, chosen, optional = true, problem }: { slots: string[]; chosen?: string | null; optional?: boolean; problem?: string }) {
  const days = [...new Set(slots.map((slot) => slot.slice(0, 10)))];
  return (
    <fieldset className='field' id='f-slot' tabIndex={-1}>
      <legend>When do you want to come by?</legend>
      <p className='why'>
        {shelter.visits.minutes} minutes, just for you and this animal. These are our real opening hours, and a time that is gone doesn’t show up.
      </p>
      {slots.length === 0 ? (
        <p>
          <strong>Every time in the next {shelter.visits.daysAhead} days is taken.</strong> Send this anyway, and we’ll call you with a time.
        </p>
      ) : (
        <div className='slots' tabIndex={0} role='group' aria-label='Free times'>
          {optional && (
            <div className='taps' style={{ paddingTop: 14 }}>
              <label className='tap'>
                <input type='radio' name='slot' value='' defaultChecked={!chosen} />
                <span>I’ll pick a time later</span>
              </label>
            </div>
          )}
          {days.map((day) => (
            <div key={day}>
              <h4>{fullDate(day)}</h4>
              <div className='taps'>
                {slots
                  .filter((slot) => slot.startsWith(day))
                  .map((slot) => (
                    <label className='tap' key={slot}>
                      <input type='radio' name='slot' value={slot} defaultChecked={chosen === slot} />
                      <span>{clock(slot.slice(11))}</span>
                    </label>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {problem && <p className='problem'>{problem}</p>}
    </fieldset>
  );
}

const MAIL_OFF = ' But no email went out, so save the address of this page.';
/** What just happened, on the page itself, whether an email went out or not. */
export function News({ text, mail, visit }: { text?: string; mail?: string; visit?: string }) {
  if (!text) return null;
  return (
    <div className='say' role='status'>
      <p>
        <strong>{text}</strong>
        {mail === 'off' && MAIL_OFF}
        {visit === 'taken' && ' But somebody took that visit time a moment before you. Please pick another below.'}
      </p>
    </div>
  );
}
