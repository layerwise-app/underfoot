import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { shelter } from '~/shelter.config';
import { ROLE_LABEL } from '~/domain/roles';
import { AuthPage, TextField, Wrong } from '~/components/site/AuthPage';
import { getInvitation, joinStaff } from '~/lib/api/staff.functions';
import { authClient } from '~/lib/auth-client';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/join/$token')({
  loader: ({ params }) => getInvitation({ data: { token: params.token } }),
  head: () => {
    const tags = seo({ title: `Join the staff: ${shelter.name}`, noindex: true });
    return { ...tags, meta: [...tags.meta, { name: 'referrer', content: 'no-referrer' }] };
  },
  component: Join
});

const DOES = { owner: 'can do everything, and invites people', staff: 'takes care of animals and requests', lead: 'takes care of volunteer shifts' };

function Join() {
  const invite = Route.useLoaderData();
  const { token } = Route.useParams();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  if (!invite)
    return (
      <AuthPage title='Used or too old'>
        <p style={{ marginTop: 0 }}>An invitation works 1 time, within {shelter.limits.inviteDays} days. Ask an owner for a new link.</p>
        <p style={{ margin: 0 }}>
          <Link className='link' to='/sign-in'>
            I have an account already
          </Link>
        </p>
      </AuthPage>
    );
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    setBusy(true);
    setWrong('');
    setFields({});
    const result = await joinStaff({ data: { token, name: String(form.get('name')), password } }).catch(() => null);
    if (!result?.ok) {
      setBusy(false);
      setFields(result?.fields ?? {});
      return setWrong(result?.message ?? 'We can’t reach the server. Try again in a moment.');
    }
    const { error } = await authClient.signIn.email({ email: result.data.email, password });
    if (error) return router.navigate({ to: '/sign-in' });
    await router.invalidate();
    await router.navigate({ to: '/dashboard/$', params: { _splat: '' } });
  };
  return (
    <AuthPage title='Come on in'>
      <form method='post' onSubmit={send}>
        <p style={{ marginTop: 0 }}>
          {invite.invitedBy} invited {invite.email} as <strong>{ROLE_LABEL[invite.role].toLowerCase()}</strong>, who {DOES[invite.role]}.
        </p>
        <TextField id='name' name='name' label='Your name' hint='It goes next to everything you change.' autoComplete='name' required maxLength={80} problem={fields.name} />
        <TextField id='password' name='password' type='password' label='A password' hint='10 characters or more. If you worked here before, use your old one.' autoComplete='new-password' minLength={10} maxLength={128} required problem={fields.password} />
        <Wrong>{wrong}</Wrong>
        <button className='btn' disabled={busy}>
          {busy ? 'Opening…' : 'Join the staff'}
        </button>
      </form>
    </AuthPage>
  );
}
