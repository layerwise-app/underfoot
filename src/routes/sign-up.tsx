import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { shelter } from '~/shelter.config';
import { AuthPage, CodeField, TextField, Wrong } from '~/components/site/AuthPage';
import { confirmOwner, startOwner } from '~/lib/api/staff.functions';
import { authClient } from '~/lib/auth-client';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/sign-up')({
  head: () => seo({ title: `First owner: ${shelter.name}`, noindex: true }),
  component: SignUp
});

/** Only for the first owner. The password is set after the code is right, so
 * nobody can prepare an account for somebody else's address. */
function SignUp() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState('');
  const run = async (work: () => Promise<{ ok: true } | { ok: false; message: string }>) => {
    setBusy(true);
    setWrong('');
    const result = await work().catch(() => ({ ok: false as const, message: 'We can’t reach the server. Try again in a moment.' }));
    setBusy(false);
    if (!result.ok) setWrong(result.message);
    return result.ok;
  };
  const start = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => startOwner({ data: { email } }))) setSent(true);
  };
  const finish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    if (!(await run(() => confirmOwner({ data: { email, code, name: String(form.get('name')), password } })))) return;
    const { error } = await authClient.signIn.email({ email, password });
    if (error) return router.navigate({ to: '/sign-in' });
    await router.invalidate();
    await router.navigate({ to: '/dashboard/$', params: { _splat: '' } });
  };
  return (
    <AuthPage title='First owner'>
      {!sent ? (
        <form method='post' onSubmit={start}>
          <p style={{ marginTop: 0 }}>This works 1 time, for the owner’s address in the config file. Everybody else joins by invitation.</p>
          <TextField id='email' type='email' label='The owner’s email' autoComplete='email' required value={email} onChange={(event) => setEmail(event.target.value)} />
          <Wrong>{wrong}</Wrong>
          <button className='btn' disabled={busy}>
            {busy ? 'Sending…' : 'Send me a code'}
          </button>
        </form>
      ) : (
        <form method='post' onSubmit={finish}>
          <p style={{ marginTop: 0 }}>
            If {email} is the owner’s address, a code is on its way.{' '}
            <button type='button' className='link as-text' onClick={() => setSent(false)}>
              Use another address
            </button>
          </p>
          <CodeField value={code} onChange={setCode} />
          <TextField id='name' name='name' label='Your name' hint='It goes next to everything you change.' autoComplete='name' required maxLength={80} />
          <TextField id='password' name='password' type='password' label='A new password' hint='10 characters or more.' autoComplete='new-password' minLength={10} maxLength={128} required />
          <Wrong>{wrong}</Wrong>
          <button className='btn' disabled={busy || code.length < 6}>
            {busy ? 'Opening…' : 'Open the shelter'}
          </button>
        </form>
      )}
      <p style={{ margin: '26px 0 0' }}>
        <Link className='link' to='/sign-in'>
          I have an account
        </Link>
      </p>
    </AuthPage>
  );
}
