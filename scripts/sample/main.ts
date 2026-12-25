/** `npm run sample`: fills the local database and bucket with series to look at. */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { getPlatformProxy } from 'wrangler';
import { parseArguments } from './arguments';
import { BUILT_IN } from './built-in';
import { drawFigure } from './figures';
import { load, type Image } from './load';
import { openingWith, parseManifest, type Sample } from './manifest';

const arguments_ = parseArguments(process.argv.slice(2));
if (!arguments_.ok) fail(arguments_.error);
const { folder, state, first } = arguments_.value;

const data: unknown =
  folder === null
    ? BUILT_IN
    : (JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8')) as unknown);
const read = parseManifest(data);
if (!read.ok) fail(read.error);
const parsed = first === null ? read : openingWith(read.value, first);
if (!parsed.ok) fail(parsed.error);

// Read every photo before clearing anything.
const images = new Map<string, Image>();
for (const series of parsed.value.series) {
  for (const { file } of series.photos) {
    images.set(file, folder === null ? await drawn(parsed.value, file) : await own(folder, file));
  }
}

execFileSync(
  process.execPath,
  ['node_modules/wrangler/bin/wrangler.js', 'd1', 'migrations', 'apply', 'DB', '--local'].concat(
    '--persist-to',
    state,
  ),
  { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, CI: 'true' } },
);

// Local bindings only, whatever the configuration says.
const platform = await getPlatformProxy<{ DB: D1Database; PHOTOS: R2Bucket }>({
  persist: { path: join(state, 'v3') },
  remoteBindings: false,
});
try {
  await load(platform.env.DB, platform.env.PHOTOS, parsed.value, (file) => {
    const image = images.get(file);
    return image ? Promise.resolve(image) : Promise.reject(new Error(`No image for ${file}`));
  });
} finally {
  await platform.dispose();
}
console.log(`Loaded ${parsed.value.series.length} series and ${images.size} photos locally.`);

async function drawn(sample: Sample, file: string): Promise<Image> {
  const figures = BUILT_IN.series.flatMap((series) => series.photos);
  const found = figures.find((photo) => photo.file === file);
  const series = sample.series.find((one) => one.photos.some((photo) => photo.file === file));
  const photo = series?.photos.find((one) => one.file === file);
  if (!found || !series || !photo) throw new Error(`No figure for ${file}`);
  const paper = photo.details.paper ?? series.series.paper;
  const bytes = await drawFigure(found.figure, found, paper);
  return { bytes, width: found.width, height: found.height };
}

/** Upright, without location or other metadata, and in its own colour profile. */
async function own(directory: string, file: string): Promise<Image> {
  const { data: bytes, info } = await sharp(join(directory, file))
    .rotate()
    .keepIccProfile()
    .jpeg({ quality: 92 })
    .toBuffer({ resolveWithObject: true });
  return { bytes, width: info.width, height: info.height };
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
