import { Link } from '@tanstack/react-router';
import { THINGS } from '~/domain/size';
import { Page } from './site/Shell';

export function NotFound() {
  return (
    <Page wall>
      <section className='wall wrap' style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 30, paddingTop: 40, minHeight: 'calc(66svh)' }}>
        <div style={{ flex: '1 1 340px', paddingBottom: 44 }}>
          <h1 className='name' style={{ fontSize: 'clamp(3.4rem, 11vw, 10rem)', margin: '0 0 0.24em' }}>
            Nobody here.
          </h1>
          <p className='lead' style={{ maxWidth: '26em' }}>
            This page doesn’t exist, or it moved out. The animals are where they always are.
          </p>
          <p style={{ margin: 0 }}>
            <Link to='/animals' className='btn'>
              See the animals
            </Link>
          </p>
        </div>
        <img src={THINGS.boots.src} alt='A pair of empty work boots' width={250} height={298} style={{ display: 'block' }} />
      </section>
    </Page>
  );
}
