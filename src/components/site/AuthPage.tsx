import { Link } from '@tanstack/react-router';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { shelter } from '~/shelter.config';
import { TopLine } from './Shell';

/** Signing in is a door, not a page of its own: 1 form, on the floor. */
export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className='auth wall'>
      <TopLine open='Staff door' />
      <main className='wrap auth-in'>
        <h1 className='name'>{title}</h1>
        <div className='auth-box'>
          <noscript>
            <p style={{ marginTop: 0 }}>
              <strong>The staff side needs JavaScript.</strong> The public pages don’t.
            </p>
          </noscript>
          {children}
        </div>
      </main>
      <footer className='auth-foot wrap'>
        <Link className='link' to='/'>
          Back to {shelter.name}
        </Link>
        <a className='link' href='https://layerwise.app' target='_blank' rel='noopener'>
          Powered by Layerwise
        </a>
      </footer>
    </div>
  );
}

export function TextField({ label, hint, problem, id, ...input }: { label: string; hint?: string; problem?: string; id: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className='field'>
      <label htmlFor={id}>{label}</label>
      {hint && (
        <p className='why' id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <input id={id} className='input' aria-describedby={hint ? `${id}-hint` : undefined} aria-invalid={problem ? true : undefined} {...input} />
      {problem && <p className='problem'>{problem}</p>}
    </div>
  );
}

export const CodeField = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
  <TextField
    id='code'
    label='The 6-digit code'
    hint='It’s in the email, and it works for 5 minutes.'
    inputMode='numeric'
    autoComplete='one-time-code'
    pattern='[0-9]{6}'
    maxLength={6}
    required
    value={value}
    onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
  />
);

export const Wrong = ({ children }: { children: ReactNode }) =>
  children ? (
    <p className='problem' role='alert' style={{ marginBottom: 20 }}>
      {children}
    </p>
  ) : null;
