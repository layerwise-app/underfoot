import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { shelter } from '~/shelter.config';
import { AuthPage, CodeField, TextField, Wrong } from '~/components/site/AuthPage';
import { authClient } from '~/lib/auth-client';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/forgot-password')({
  head: () => seo({ title: `New password: ${shelter.name}`, noindex: true }),
  component: Forgot
});

function Forgot() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState('');
  const words = (status: number, other: string) =>
    status === 429 ? 'That was a lot of tries, or today’s emails are used up. Please try again later.' : status === 0 ? 'We can’t reach the server. Try again in a moment.' : other;
  const start = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setWrong('');
    const { error } = await authClient.emailOtp.requestPasswordReset({ email }).catch(() => ({ error: { status: 0 } }));
    setBusy(false);
    if (error) return setWrong(words(error.status, 'That didn’t work. Check the address.'));
    setSent(true);
  };
  const finish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password'));
    setBusy(true);
    setWrong('');
    const { error } = await authClient.emailOtp.resetPassword({ email, otp: code, password }).catch(() => ({ error: { status: 0 } }));
    if (error) {
      setBusy(false);
      return setWrong(words(error.status, 'That code isn’t right, or it’s too old. After 3 wrong tries, ask for a new code.'));
    }
    const signedIn = await authClient.signIn.email({ email, password });
    if (signedIn.error) return router.navigate({ to: '/sign-in' });
    await router.invalidate();
    await router.navigate({ to: '/dashboard/$', params: { _splat: '' } });
  };
  return (
    <AuthPage title='New password'>
      {!sent ? (
        <form method='post' onSubmit={start}>
          <TextField id='email' type='email' label='Your staff email' autoComplete='email' required value={email} onChange={(event) => setEmail(event.target.value)} />
          <Wrong>{wrong}</Wrong>
          <button className='btn' disabled={busy}>
            {busy ? 'Sending…' : 'Send me a code'}
          </button>
        </form>
      ) : (
        <form method='post' onSubmit={finish}>
          <p style={{ marginTop: 0 }}>
            If {email} works here, a code is on its way.{' '}
            <button type='button' className='link as-text' onClick={() => setSent(false)}>
              Use another address
            </button>
          </p>
          <CodeField value={code} onChange={setCode} />
          <TextField id='password' name='password' type='password' label='A new password' hint='10 characters or more. Other devices are signed out.' autoComplete='new-password' minLength={10} maxLength={128} required />
          <Wrong>{wrong}</Wrong>
          <button className='btn' disabled={busy || code.length < 6}>
            {busy ? 'Saving…' : 'Save and go in'}
          </button>
        </form>
      )}
      <p style={{ margin: '26px 0 0' }}>
        <Link className='link' to='/sign-in'>
          Back to the staff door
        </Link>
      </p>
    </AuthPage>
  );
}
