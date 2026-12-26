// Gets photos of 1 sample animal ready for the site.
//
//   pnpm photo <slug> <photo.jpg> [more.jpg ...] [options]
//   pnpm photo <slug> --cutout <file.png> [options]     keeps the photos it has
//
//   --cutout <file.png>      the animal alone on a transparent background
//   --face <x,y,w,h>         where the head is in the cutout, from 0 to 1
//   --close <file.png>       a sharper close-up for the life-size part, cut out
//   --close-cm <n>           how high that close-up is in real life, in cm
//   --stands <n>             how high the whole cutout is in real life, in cm
//   --tight                  pull a rough edge in; leave out for soft hair
//   --name "Gravy"           name on the share picture (default: the slug)
//   --crop <x,y,w,h>         crop for the photos, from 0 to 1; repeat per photo
//
// Writes WebP sizes, a face close-up, and a share picture to
// public/animals/<slug>/ and their sizes to sample/photos/<slug>.json.
// Location data and other metadata are dropped.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import opentype from 'opentype.js';
import sharp from 'sharp';

const WIDTHS = [480, 960, 1600];
const WALL = '#8fcdf2';
const FLOOR = '#fbf7ee';
const INK = '#141210';

const files = [];
const crops = [];
const options = {};
const args = process.argv.slice(2);
let tight = false;
const slug = args.shift();
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--crop') crops.push(args[++i]);
  else if (args[i] === '--tight') tight = true;
  else if (args[i].startsWith('--')) options[args[i].slice(2)] = args[++i];
  else files.push(args[i]);
}
const record = join('sample/photos', `${slug}.json`);
const keeps = files.length === 0 && Boolean(options.cutout) && existsSync(record);
if (!slug || !/^[a-z0-9-]+$/.test(slug) || (files.length === 0 && !keeps)) {
  console.error('Usage: pnpm photo <slug> <photo.jpg> [more.jpg] [--cutout file.png] [--face x,y,w,h] [--name "Name"]');
  process.exit(1);
}
for (const file of [...files, options.cutout, options.close].filter(Boolean)) {
  if (!existsSync(file)) {
    console.error(`No file at ${file}`);
    process.exit(1);
  }
}

const out = join('public/animals', slug);
if (!keeps) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
mkdirSync('sample/photos', { recursive: true });

const box = (text, width, height) => {
  const [x, y, w, h] = text.split(',').map(Number);
  const left = Math.round(x * width);
  const top = Math.round(y * height);
  return {
    left,
    top,
    width: Math.min(width - left, Math.round(w * width)),
    height: Math.min(height - top, Math.round(h * height))
  };
};

async function upright(file) {
  return sharp(await sharp(file).rotate().toBuffer());
}

const manifest = { photos: keeps ? JSON.parse(readFileSync(record, 'utf8')).photos : [] };
for (const [index, file] of files.entries()) {
  let image = await upright(file);
  const size = await image.metadata();
  if (crops[index] && crops[index] !== '-') {
    image = sharp(await image.extract(box(crops[index], size.width, size.height)).toBuffer());
  }
  const { width, height } = await image.metadata();
  for (const target of WIDTHS) {
    await image
      .clone()
      .resize({ width: Math.min(target, width) })
      .webp({ quality: target > 1000 ? 72 : 76 })
      .toFile(join(out, `${index + 1}-${target}.webp`));
  }
  const scale = Math.min(1, 1600 / width);
  manifest.photos.push({
    src: `/animals/${slug}/${index + 1}`,
    width: Math.round(width * scale),
    height: Math.round(height * scale)
  });
}

let cut = null;
if (options.cutout) {
  let clean = options.cutout;
  if (tight) {
    // Pull the edge in slightly, so no grass or wall color rings the fur.
    const { data, info } = await sharp(options.cutout)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const alpha = await sharp(options.cutout)
      .ensureAlpha()
      .extractChannel(3)
      .blur(Math.max(0.6, info.width / 1400))
      .linear(2, -150)
      .raw()
      .toBuffer();
    for (let i = 0; i < alpha.length; i++) {
      data[i * 4 + 3] = Math.min(data[i * 4 + 3], alpha[i]);
    }
    clean = await sharp(data, { raw: info }).png().toBuffer();
  }
  cut = await sharp(clean).trim({ threshold: 8 }).png().toBuffer();
  const { width, height } = await sharp(cut).metadata();
  for (const [name, h, q] of [['cutout', 1100, 82], ['cutout-s', 440, 78]]) {
    await sharp(cut)
      .resize({ height: Math.min(h, height) })
      .webp({ quality: q, alphaQuality: 90 })
      .toFile(join(out, `${name}.webp`));
  }
  manifest.cutout = { src: `/animals/${slug}/cutout`, ratio: +(width / height).toFixed(4) };
  // The life-size part. It can be 25 cm on a screen with 75 pixels per
  // centimeter, so it comes from the biggest file there is.
  const part = options.close
    ? sharp(await sharp(options.close).trim({ threshold: 8 }).png().toBuffer())
    : options.face
      ? sharp(await sharp(cut).extract(box(options.face, width, height)).png().toBuffer())
      : null;
  if (part) {
    const size = await part.metadata();
    await part
      .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80, alphaQuality: 90 })
      .toFile(join(out, 'face.webp'));
    manifest.face = {
      src: `/animals/${slug}/face.webp`,
      ratio: +(size.width / size.height).toFixed(4),
      // Its real height as a share of the whole cutout's height.
      share: +(options.close ? Number(options['close-cm']) / Number(options.stands) : size.height / height).toFixed(4)
    };
  }
}

// Share picture: 1200 x 630, the name painted on the wall.
const font = opentype.parse(
  new Uint8Array(
    readFileSync('node_modules/@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff')
  ).buffer
);
const name = options.name ?? slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
let fontSize = 210;
while (font.getAdvanceWidth(name, fontSize) > (cut ? 600 : 560)) fontSize -= 6;
const word = font.getPath(name, 56, 330, fontSize).toPathData(1);
const small = font.getPath('Underfoot, Tulsa', 60, 602, 30).toPathData(1);
const layers = [
  {
    input: Buffer.from(
      `<svg width="1200" height="630"><rect y="556" width="1200" height="74" fill="${FLOOR}"/><path d="${word}" fill="${INK}"/><path d="${small}" fill="${INK}"/></svg>`
    )
  }
];
if (cut) {
  const animal = await sharp(cut).resize({ width: 480, height: 520, fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
  layers.push({ input: animal.data, left: 1160 - animal.info.width, top: 584 - animal.info.height });
} else {
  layers.push({
    input: await sharp(files[0]).rotate().resize(520, 556, { fit: 'cover', position: 'attention' }).toBuffer(),
    left: 680,
    top: 0
  });
}
await sharp({ create: { width: 1200, height: 630, channels: 3, background: WALL } })
  .composite(layers)
  .jpeg({ quality: 82 })
  .toFile(join(out, 'share.jpg'));

writeFileSync(record, JSON.stringify(manifest, null, 2) + '\n');
console.log(`${slug}: ${manifest.photos.length} photo(s)${cut ? ', cutout' : ''}${manifest.face ? ', face' : ''}, share picture`);
