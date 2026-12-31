/** `npm run sample`: fills the local database and bucket with series to look at. */
import { execFileSync } from 'node:child_process';
import { cp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { getPlatformProxy } from 'wrangler';
import { readJpeg } from '../../src/domain/jpeg';
import { parseArguments } from './arguments';
import { BUILT_IN } from './built-in';
import { drawFigure } from './figures';
import { load, openWith } from './load';
import { openingWith, parseManifest, type Sample } from './manifest';

const arguments_ = parseArguments(process.argv.slice(2));
if (!arguments_.ok) fail(arguments_.error);
const { folder, state, first, copies } = arguments_.value;

const data: unknown =
  folder === null
    ? BUILT_IN
    : (JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8')) as unknown);
const read = parseManifest(data);
if (!read.ok) fail(read.error);
const parsed = first === null ? read : openingWith(read.value, first);
if (!parsed.ok) fail(parsed.error);

// Read and check every photo before clearing anything.
const images = new Map<string, Uint8Array>();
for (const series of parsed.value.series) {
  for (const { file } of series.photos) {
    const bytes =
      folder === null ? await drawn(parsed.value, file) : await readFile(join(folder, file));
    const checked = readJpeg(bytes);
    if (!checked.ok) fail(`${file}: ${checked.error}`);
    images.set(file, bytes);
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

await onDatabase(state, async ({ DB, PHOTOS, IMAGES }) => {
  const warnings = await load(DB, { bucket: PHOTOS, images: IMAGES }, parsed.value, (file) => {
    const image = images.get(file);
    return image ? Promise.resolve(image) : Promise.reject(new Error(`No image for ${file}`));
  });
  for (const warning of warnings) console.warn(warning);
});

// Once the first is closed, so that everything is on disk.
for (const copy of copies) {
  await rm(copy.directory, { recursive: true, force: true });
  await cp(state, copy.directory, { recursive: true });
  const slug = copy.first;
  if (slug !== null) await onDatabase(copy.directory, ({ DB }) => openWith(DB, slug));
}
console.log(`Loaded ${parsed.value.series.length} series and ${images.size} photos locally.`);

/** Local bindings only, whatever the configuration says. */
async function onDatabase(
  directory: string,
  use: (env: { DB: D1Database; PHOTOS: R2Bucket; IMAGES: ImagesBinding }) => Promise<void>,
): Promise<void> {
  const platform = await getPlatformProxy<{
    DB: D1Database;
    PHOTOS: R2Bucket;
    IMAGES: ImagesBinding;
  }>({ persist: { path: join(directory, 'v3') }, remoteBindings: false });
  try {
    await use(platform.env);
  } finally {
    await platform.dispose();
  }
}

async function drawn(sample: Sample, file: string): Promise<Uint8Array> {
  const figures = BUILT_IN.series.flatMap((series) => series.photos);
  const found = figures.find((photo) => photo.file === file);
  const series = sample.series.find((one) => one.photos.some((photo) => photo.file === file));
  const photo = series?.photos.find((one) => one.file === file);
  if (!found || !series || !photo) throw new Error(`No figure for ${file}`);
  return drawFigure(found.figure, found, photo.details.paper ?? series.series.paper);
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
