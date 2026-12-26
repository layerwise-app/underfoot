import { shelter } from '~/shelter.config';

/** Photos are made smaller here, in the browser. Drawing them again on a
 * canvas also leaves out where and when they were taken. */

export type Ready = { kind: 'photo' | 'cutout' | 'share'; width: number; height: number; files: Array<{ suffix: string; blob: Blob }>; small: Blob; preview: string };
export class PhotoProblem extends Error {}

const SIZES = { photo: [['-480.webp', 480], ['-960.webp', 960], ['-1600.webp', 1600]], cutout: [['-s.webp', 440], ['.webp', 1000]] } as const;

async function looksLikeImage(file: File) {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const text = String.fromCharCode(...head);
  return (head[0] === 0xff && head[1] === 0xd8) || text.slice(1, 4) === 'PNG' || (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP');
}

const draw = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const paint = canvas.getContext('2d')!;
  paint.imageSmoothingQuality = 'high';
  return { canvas, paint };
};
const toFile = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));

/** WebP where the browser can write it. Safari can't, so it gets JPEG, or
 * PNG when the background is transparent. */
async function encode(canvas: HTMLCanvasElement, clear: boolean, quality = 0.82): Promise<Blob> {
  const webp = await toFile(canvas, 'image/webp', quality);
  if (webp?.type === 'image/webp') return webp;
  const other = await toFile(canvas, clear ? 'image/png' : 'image/jpeg', quality);
  if (!other) throw new PhotoProblem('This browser couldn’t save the photo. Try another browser.');
  return other;
}

/** Where the animal is in a picture with a clear background, or null. */
function subject(canvas: HTMLCanvasElement) {
  const small = draw(200, (200 * canvas.height) / canvas.width);
  small.paint.drawImage(canvas, 0, 0, small.canvas.width, small.canvas.height);
  const { data, width, height } = small.paint.getImageData(0, 0, small.canvas.width, small.canvas.height);
  let left = width, right = -1, top = height, bottom = -1, clear = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! < 24) {
        clear++;
        continue;
      }
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  if (clear < width * height * 0.04 || right < 0) return null;
  const k = canvas.width / width;
  return { x: left * k, y: top * k, w: (right - left + 1) * k, h: (bottom - top + 1) * k };
}

export async function readPhoto(file: File): Promise<Ready> {
  if (file.size > shelter.limits.photoBytes) throw new PhotoProblem(`${file.name} is over ${shelter.limits.photoBytes / 1024 / 1024} MB.`);
  if (!(await looksLikeImage(file))) throw new PhotoProblem(`${file.name} isn’t a JPEG, PNG, or WebP photo.`);
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new PhotoProblem(`${file.name} doesn’t open. It may be damaged.`);
  });
  const fit = Math.min(1, 2400 / Math.max(image.width, image.height));
  const full = draw(image.width * fit, image.height * fit);
  full.paint.drawImage(image, 0, 0, full.canvas.width, full.canvas.height);
  const box = file.type === 'image/jpeg' ? null : subject(full.canvas);
  const kind = box ? 'cutout' : 'photo';
  const area = box ?? { x: 0, y: 0, w: full.canvas.width, h: full.canvas.height };
  const files: Ready['files'] = [];
  for (const [suffix, size] of SIZES[kind]) {
    const scale = Math.min(1, size / (kind === 'photo' ? area.w : area.h));
    const { canvas, paint } = draw(area.w * scale, area.h * scale);
    paint.drawImage(full.canvas, area.x, area.y, area.w, area.h, 0, 0, canvas.width, canvas.height);
    files.push({ suffix, blob: await encode(canvas, kind === 'cutout') });
  }
  return { kind, width: Math.round(area.w), height: Math.round(area.h), files, small: files[0]!.blob, preview: URL.createObjectURL(files[0]!.blob) };
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((done, fail) => {
    const image = new Image();
    image.onload = () => done(image);
    image.onerror = fail;
    image.src = src;
  });

/** The picture people see when they send the link: the name on the wall, and
 * the animal on the floor. */
export async function sharePicture(name: string, ready: Ready): Promise<Ready> {
  const { wall, paper, ink } = shelter.colors;
  const { canvas, paint } = draw(1200, 630);
  await document.fonts.load("200px 'Bagel Fat One'");
  paint.fillStyle = wall;
  paint.fillRect(0, 0, 1200, 630);
  paint.fillStyle = paper;
  paint.fillRect(0, 574, 1200, 56);
  paint.fillStyle = ink;
  paint.fillRect(0, 570, 1200, 5);
  let size = 230;
  do paint.font = `${size}px 'Bagel Fat One'`;
  while (paint.measureText(name).width > 1080 && (size -= 6) > 60);
  paint.textBaseline = 'alphabetic';
  paint.fillText(name, 56, 60 + size * 0.76);
  const image = await loadImage(URL.createObjectURL(ready.files.at(-1)!.blob));
  const high = Math.min(430, (760 * image.height) / image.width);
  const wide = (high * image.width) / image.height;
  paint.drawImage(image, 1200 - 56 - wide, 571 - high, wide, high);
  paint.font = `700 30px 'Wix Madefor Text Variable'`;
  paint.fillText(`${shelter.name}, ${shelter.contact.city}`, 60, 545);
  const blob = await toFile(canvas, 'image/jpeg', 0.86);
  if (!blob) throw new PhotoProblem('The share picture didn’t work.');
  return { kind: 'share', width: 1200, height: 630, files: [{ suffix: '.jpg', blob }], small: blob, preview: '' };
}
