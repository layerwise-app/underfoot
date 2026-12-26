import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { shelter } from '~/shelter.config';
import { AuthPage, TextField, Wrong } from '~/components/site/AuthPage';
import { authClient } from '~/lib/auth-client';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/sign-in')({
  validateSearch: (raw: Record<string, unknown>): { no?: 'yes' } => (String(raw.no ?? '') === 'yes' ? { no: 'yes' } : {}),
  head: () => seo({ title: `Staff door: ${shelter.name}`, noindex: true }),
  component: SignIn
});

function SignIn() {
  const router = useRouter();
  const { no } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(no ? 'You’re signed in, but this account isn’t on the staff list. Ask an owner for an invitation.' : '');
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setWrong('');
    const { error } = await authClient.signIn.email({ email: String(form.get('email')), password: String(form.get('password')) }).catch(() => ({ error: { status: 0, message: '' } }));
    if (error) {
      setBusy(false);
      return setWrong(
        error.status === 429
          ? 'That was a lot of tries. Please wait an hour, or set a new password.'
          : error.status === 403
            ? 'This address isn’t confirmed yet. Set a new password, and that confirms it.'
            : error.status === 401
              ? 'That email and password don’t go together.'
              : 'We can’t reach the server. Try again in a moment.'
      );
    }
    await router.invalidate();
    await router.navigate({ to: '/dashboard/$', params: { _splat: '' } });
  };
  return (
    <AuthPage title='Staff door'>
      <form method='post' onSubmit={send}>
        <TextField id='email' name='email' type='email' label='Email' autoComplete='email' required />
        <TextField id='password' name='password' type='password' label='Password' autoComplete='current-password' required />
        <Wrong>{wrong}</Wrong>
        <button className='btn' disabled={busy}>
          {busy ? 'Opening…' : 'Go in'}
        </button>
      </form>
      <p style={{ margin: '26px 0 0' }}>
        <Link className='link' to='/forgot-password'>
          I forgot my password
        </Link>
      </p>
      <p style={{ margin: '10px 0 0' }}>
        New here? Staff joins by invitation.{' '}
        <Link className='link' to='/sign-up'>
          Set up the first owner
        </Link>
      </p>
    </AuthPage>
  );
}
