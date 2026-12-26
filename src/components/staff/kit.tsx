import { useNavigate } from '@tanstack/react-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Role } from '~/domain/types';
import type { OpInput, OpName, OpOutput, StaffResult } from '~/server/staff';
import type { Ready } from './photos';

/** The same screens run on 2 backends: the server, and the demo in the
 * visitor's own browser. */
export type Backend = {
  base: '/dashboard' | '/demo';
  call: <K extends OpName>(op: K, input: OpInput<K>) => Promise<StaffResult<OpOutput<K>>>;
  addPhoto: (animalId: string, alt: string, ready: Ready) => Promise<StaffResult<{ src: string }>>;
  leave: () => void;
};
type Staff = Backend & { role: Role; name: string; say: (text: string, bad?: boolean) => void };

export const StaffContext = createContext<Staff | null>(null);
export const useStaff = () => useContext(StaffContext)!;

/** Reads something, and reads it again after a change. */
export function useRead<K extends OpName>(op: K, input: OpInput<K>) {
  const { call } = useStaff();
  const key = JSON.stringify(input);
  const [data, setData] = useState<OpOutput<K> | null>(null);
  const [problem, setProblem] = useState('');
  const turn = useRef(0);
  const again = useCallback(async () => {
    const mine = ++turn.current;
    const result = await call(op, JSON.parse(key) as OpInput<K>).catch(() => null);
    if (mine !== turn.current) return;
    if (result?.ok) {
      setData(result.data);
      setProblem('');
    } else setProblem(result?.message ?? 'No connection. Check the Wi-Fi behind the feed bins.');
  }, [call, op, key]);
  useEffect(() => {
    setData(null);
    setProblem('');
    void again();
  }, [again]);
  return { data, problem, again };
}

/** Does something, says how it went, and tells which fields were wrong. */
export function useDo() {
  const { call, say } = useStaff();
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const go = async <K extends OpName>(op: K, input: OpInput<K>, done?: string): Promise<OpOutput<K> | null> => {
    setBusy(true);
    setFields({});
    const result = await call(op, input).catch(() => ({ ok: false as const, message: 'No connection. Nothing was changed.', fields: {}, code: 'error' as const }));
    setBusy(false);
    if (!result.ok) {
      setFields(result.fields);
      say(result.message, true);
      return null;
    }
    if (done) say(done);
    return result.data;
  };
  return { busy, fields, go };
}

export function To({ to, children, className, label }: { to: string; children: ReactNode; className?: string; label?: string }) {
  const { base } = useStaff();
  const navigate = useNavigate();
  const href = to ? `${base}/${to}` : base;
  return (
    <a
      href={href}
      className={className}
      aria-label={label}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
        event.preventDefault();
        void navigate({ href });
      }}
    >
      {children}
    </a>
  );
}
export function useGo() {
  const { base } = useStaff();
  const navigate = useNavigate();
  return (to: string) => navigate({ href: to ? `${base}/${to}` : base });
}

export function Wait({ problem, again, children }: { problem: string; again: () => void; children?: ReactNode }) {
  return problem ? (
    <div className='s-block' role='alert'>
      <h1 className='name mid'>Hm.</h1>
      <p>
        <strong>{problem}</strong>
      </p>
      <button type='button' className='btn' onClick={again}>
        Try again
      </button>
    </div>
  ) : (
    <p className='s-wait' role='status'>
      {children ?? 'Looking…'}
    </p>
  );
}

export function Title({ children, end }: { children: ReactNode; end?: ReactNode }) {
  return (
    <div className='s-title'>
      <h1 className='name'>{children}</h1>
      {end}
    </div>
  );
}

export function download(file: string, text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  link.download = file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

export function Export({ op }: { op: 'export.animals' | 'export.requests' | 'export.shifts' }) {
  const { go, busy } = useDo();
  return (
    <button
      type='button'
      className='btn btn-line'
      disabled={busy}
      onClick={async () => {
        const result = await go(op, {}, 'The file is in your downloads.');
        if (result) download(result.file, result.csv);
      }}
    >
      {busy ? 'Packing…' : 'Download as CSV'}
    </button>
  );
}

/** Big tap targets for 1 choice. */
export function Taps<T extends string>({ name, label, value, options, onPick, hint }: { name: string; label: string; value: T | ''; options: ReadonlyArray<{ value: T; label: string }>; onPick: (value: T) => void; hint?: string }) {
  return (
    <fieldset className='field'>
      <legend>{label}</legend>
      {hint && <p className='why'>{hint}</p>}
      <div className='taps'>
        {options.map((option) => (
          <label className='tap' key={option.value}>
            <input type='radio' name={name} checked={value === option.value} onChange={() => onPick(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const ago = (at: number, now = Date.now()) => {
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  return `${Math.round(hours / 24)} days ago`;
};
