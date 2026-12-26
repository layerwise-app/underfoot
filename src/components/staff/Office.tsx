import { useEffect, useState } from 'react';
import { localDate, longDate } from '~/domain/dates';
import { ROLE_LABEL } from '~/domain/roles';
import type { Role } from '~/domain/types';
import { shelter } from '~/shelter.config';
import { Taps, Title, useDo, useRead, useStaff, Wait } from './kit';

export function Needs() {
  const { data, problem, again } = useRead('needs.get', {});
  const { go, busy } = useDo();
  const [rows, setRows] = useState<Array<{ label: string; amount: string }>>([]);
  useEffect(() => {
    if (data) setRows(data.map(({ label, amount }) => ({ label, amount })));
  }, [data]);
  const set = (i: number, change: Partial<(typeof rows)[number]>) => setRows(rows.map((row, at) => (at === i ? { ...row, ...change } : row)));
  return (
    <>
      <Title>Things we need</Title>
      <p className='lead'>This list is on the home page and the visit page, right now.</p>
      {!data ? (
        <Wait problem={problem} again={again} />
      ) : (
        <form
            method='post'
          className='form'
          onSubmit={async (event) => {
            event.preventDefault();
            if (await go('needs.save', { needs: rows }, 'The list is up.')) void again();
          }}
        >
          <ul className='s-needs'>
            {rows.map((row, i) => (
              <li key={i}>
                <input className='input' aria-label='What' placeholder='What' maxLength={60} value={row.label} onChange={(event) => set(i, { label: event.target.value })} />
                <input className='input' aria-label='How much' placeholder='How much' maxLength={20} value={row.amount} onChange={(event) => set(i, { amount: event.target.value })} />
                <button type='button' className='btn btn-line' aria-label={`We have ${row.label || 'this'} now`} onClick={() => setRows(rows.filter((_, at) => at !== i))}>
                  Got it
                </button>
              </li>
            ))}
          </ul>
          {rows.length === 0 && <p>Nothing on the list.</p>}
          <p className='step-go'>
            <button type='button' className='btn btn-line' disabled={rows.length >= 20} onClick={() => setRows([...rows, { label: '', amount: '' }])}>
              Add a thing
            </button>
            <button className='btn btn-poppy' disabled={busy}>
              {busy ? 'Saving…' : 'Put it on the site'}
            </button>
          </p>
        </form>
      )}
    </>
  );
}

const ROLES = [
  { value: 'staff', label: 'Staff: animals and requests' },
  { value: 'lead', label: 'Shift lead: volunteers only' },
  { value: 'owner', label: 'Owner: everything' }
] as const;

export function People() {
  const { data, problem, again } = useRead('people.list', {});
  const { go, busy, fields } = useDo();
  const { say } = useStaff();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('staff');
  const [link, setLink] = useState('');
  if (!data)
    return (
      <>
        <Title>People</Title>
        <Wait problem={problem} again={again} />
      </>
    );
  return (
    <>
      <Title>People</Title>
      <ul className='rows'>
        {data.members.map((member) => (
          <li key={member.userId} className='s-member'>
            <span>
              <b>{member.name}</b>, {member.email}
              <br />
              since {longDate(localDate(new Date(member.since)))}
            </span>
            <span className='s-row'>
              <select
                className='input'
                aria-label={`Role of ${member.name}`}
                value={member.role}
                disabled={busy}
                onChange={async (event) => {
                  await go('people.role', { userId: member.userId, role: event.target.value as Role }, `${member.name}: ${ROLE_LABEL[event.target.value as Role].toLowerCase()}.`);
                  void again();
                }}
              >
                {(['owner', 'staff', 'lead'] as const).map((value) => (
                  <option key={value} value={value}>
                    {ROLE_LABEL[value]}
                  </option>
                ))}
              </select>
              <button
                type='button'
                className='btn btn-line'
                disabled={busy}
                aria-label={`Remove ${member.name}`}
                onClick={async () => {
                  if (!window.confirm(`Remove ${member.name}? They’re signed out everywhere, at once.`)) return;
                  await go('people.remove', { userId: member.userId }, `${member.name} is out.`);
                  void again();
                }}
              >
                Remove
              </button>
            </span>
          </li>
        ))}
      </ul>
      <section style={{ marginTop: 44 }}>
        <h2 className='mid name'>Invite somebody</h2>
        <form
            method='post'
          className='form'
          onSubmit={async (event) => {
            event.preventDefault();
            const result = await go('people.invite', { email, role });
            if (!result) return;
            setLink(result.link);
            setEmail('');
            say(result.emailed ? 'The invitation is in their email.' : 'The invitation is ready, but no email went out. Send them the link yourself.', !result.emailed);
            void again();
          }}
        >
          <div className='field'>
            <label htmlFor='invite'>Their email</label>
            <p className='why'>The link works 1 time, within {shelter.limits.inviteDays} days.</p>
            <input id='invite' type='email' className='input' required value={email} aria-invalid={fields.email ? true : undefined} onChange={(event) => setEmail(event.target.value)} />
            {fields.email && <p className='problem'>{fields.email}</p>}
          </div>
          <Taps name='role' label='What will they do?' value={role} options={ROLES} onPick={setRole} />
          <button className='btn btn-poppy' disabled={busy}>
            {busy ? 'Inviting…' : 'Invite'}
          </button>
        </form>
        {link && (
          <div className='say' style={{ marginTop: 26 }}>
            <p>
              <strong>The link, shown 1 time:</strong>
              <br />
              <span style={{ overflowWrap: 'anywhere' }}>{link}</span>
            </p>
          </div>
        )}
      </section>
      {data.invitations.length > 0 && (
        <section style={{ marginTop: 44 }}>
          <h2 className='mid name'>Invited, not here yet</h2>
          <ul className='rows'>
            {data.invitations.map((row) => (
              <li key={row.id} className='s-invited'>
                <span>
                  <b>{row.email}</b>, {ROLE_LABEL[row.role].toLowerCase()}
                  <br />
                  until {longDate(localDate(new Date(row.expiresAt)))}
                </span>
                <button type='button' className='btn btn-line' disabled={busy} onClick={async () => (await go('people.uninvite', { id: row.id }, 'That link doesn’t work anymore.'), again())}>
                  Take it back
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
