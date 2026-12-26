import { useState } from 'react';
import { shelter } from '~/shelter.config';
import { PhotoProblem, readPhoto, type Ready } from './photos';
import { useStaff } from './kit';

/** On a phone this opens the camera or the photo roll. */
export function PhotoPicker({ onReady, label = 'Add photos', busy = false }: { onReady: (photos: Ready[]) => void | Promise<void>; label?: string; busy?: boolean }) {
  const { say } = useStaff();
  const [working, setWorking] = useState(false);
  return (
    <label className={`btn s-photo${working || busy ? ' is-busy' : ''}`}>
      {working ? 'Making it smaller…' : busy ? 'Sending…' : label}
      <input
        type='file'
        accept='image/jpeg,image/png,image/webp'
        multiple
        disabled={working || busy}
        onChange={async (event) => {
          const input = event.currentTarget;
          const files = [...(input.files ?? [])].slice(0, shelter.limits.photosPerAnimal + 1);
          if (files.length === 0) return;
          setWorking(true);
          const ready: Ready[] = [];
          for (const file of files)
            try {
              ready.push(await readPhoto(file));
            } catch (error) {
              say(error instanceof PhotoProblem ? error.message : `${file.name} didn’t work. Try another photo.`, true);
            }
          input.value = '';
          setWorking(false);
          if (ready.length > 0) await onReady(ready);
        }}
      />
    </label>
  );
}

export const PHOTO_TIP = 'JPEG, PNG, or WebP up to 10 MB. The place where it was taken is removed here, before anything is sent. Tip: on an iPhone, hold a finger on the animal in Photos, then Copy or Share the cutout. A photo without a background lets them stand on the floor.';
