import { useState, type CSSProperties } from 'react';
import { ageLabel, localDate, plural } from '~/domain/dates';
import { STATUS_LABEL, type Status } from '~/domain/types';
import { standing } from '~/components/site/pics';
import { Export, Title, To, useRead, Wait } from './kit';

const SHOW: Array<{ value: '' | Status; label: string }> = [
  { value: '', label: 'All' },
  { value: 'available', label: 'Available' },
  { value: 'hold', label: 'On hold' },
  { value: 'foster', label: 'In foster' },
  { value: 'notready', label: 'Not ready' }
];

export function AnimalList() {
  const { data, problem, again } = useRead('animal.list', {});
  const [show, setShow] = useState<'' | Status>('');
  const [find, setFind] = useState('');
  const today = localDate(new Date());
  const list = data?.filter((animal) => (!show || animal.status === show) && `${animal.name} ${animal.breed} ${animal.species}`.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <>
      <Title
        end={
          <To to='animals/new' className='btn btn-poppy'>
            Add an animal
          </To>
        }
      >
        Animals
      </Title>
      <div className='s-tools'>
        <label>
          <span className='sr'>Find by name</span>
          <input className='input' type='search' placeholder='Find by name' value={find} onChange={(event) => setFind(event.target.value)} />
        </label>
        <div className='filters' role='group' aria-label='Show'>
          {SHOW.map((item) => (
            <button key={item.value} type='button' className='s-filter' aria-pressed={show === item.value} onClick={() => setShow(item.value)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {!list ? (
        <Wait problem={problem} again={again} />
      ) : list.length === 0 ? (
        <p className='lead'>Nobody matches that.</p>
      ) : (
        <ul className='s-animals'>
          {list.map((animal) => {
            const pic = standing(animal);
            return (
              <li key={animal.id}>
                <To to={`animals/${animal.id}`}>
                  <span className='s-pic' style={{ '--high': Math.min(1, Math.max(0.35, animal.standsCm / 80)) } as CSSProperties}>
                    {pic && <img src={pic.small} alt='' loading='lazy' />}
                  </span>
                  <span>
                    <b className='name'>{animal.name}</b>
                    <br />
                    {animal.breed}, {ageLabel(animal.bornOn, today)}
                    <br />
                    <strong className={`s-status is-${animal.status}`}>{animal.resident ? 'Works here' : STATUS_LABEL[animal.status]}</strong>
                    {animal.open > 0 && `, ${plural(animal.open, 'request')}`}
                  </span>
                </To>
              </li>
            );
          })}
        </ul>
      )}
      <p style={{ marginTop: 34 }}>
        <Export op='export.animals' />
      </p>
    </>
  );
}
