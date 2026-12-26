/**
 * Bundles the browser code, the stylesheet and the font into build/public, with hashed names,
 * and records those names in build/assets.json for the Worker.
 */
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { build, type Plugin } from 'esbuild';
import sharp from 'sharp';
import { SCREENS } from '../src/web/screens.ts';

const ENTRIES = {
  css: 'src/client/site.css',
  adminCss: 'src/client/admin/admin.css',
  adminJs: 'src/client/admin/admin.ts',
  previewCss: 'src/client/admin/preview.css',
  rack: 'src/client/rack.ts',
  wall: 'src/client/wall.ts',
  photos: 'src/client/photos.ts',
  favicon: 'src/client/favicon.svg',
  blank: 'src/client/blank.svg',
};
const OUTPUT = 'build/public/assets';

await rm('build', { recursive: true, force: true });
await mkdir(OUTPUT, { recursive: true });

/** CSS has no names for media queries yet, so the stylesheet's are written in here. */
const screens: Plugin = {
  name: 'screens',
  setup(build) {
    build.onLoad({ filter: /site\.css$/ }, async ({ path }) => ({
      loader: 'css',
      contents: Object.entries(SCREENS).reduce(
        (css, [name, query]) => css.replaceAll(`(--${name})`, query),
        await readFile(path, 'utf8'),
      ),
    }));
  },
};

const { metafile } = await build({
  entryPoints: Object.values(ENTRIES),
  plugins: [screens],
  outdir: OUTPUT,
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  loader: { '.woff2': 'file', '.svg': 'copy' },
  entryNames: '[name]-[hash]',
  assetNames: '[name]-[hash]',
  metafile: true,
  logLevel: 'warning',
});

const served = (output: string) => `/assets/${basename(output)}`;

function outputOf(matches: (input: string, entry: string | undefined) => boolean): string {
  const found = Object.entries(metafile.outputs).find(([, { entryPoint, inputs }]) =>
    Object.keys(inputs).some((input) => matches(input, entryPoint)),
  );
  if (!found) throw new Error('The build is missing an expected file');
  return served(found[0]);
}

const icons = await homeScreenIcons();

const manifest = {
  ...icons,
  ...Object.fromEntries(
    Object.entries(ENTRIES).map(([name, path]) => [name, outputOf((input) => input === path)]),
  ),
  font: outputOf((input) => input.endsWith('.woff2')),
};

/** Writes a file under a name with its content in it, and returns where it is served. */
async function hashed(name: string, extension: string, content: Buffer | string): Promise<string> {
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 8);
  const file = `${name}-${hash}.${extension}`;
  await writeFile(`${OUTPUT}/${file}`, content);
  return served(file);
}

/** The favicon as PNGs, for a home screen, and the manifest that names them. */
async function homeScreenIcons() {
  const drawing = await readFile(ENTRIES.favicon);
  // The drawing is 32 units wide: the density that gives `size` pixels.
  const png = (size: number) =>
    sharp(drawing, { density: (72 * size) / 32 })
      .resize(size, size)
      .png()
      .toBuffer();
  const icon = async (name: string, size: number) => ({
    src: await hashed(name, 'png', await png(size)),
    sizes: `${size}x${size}`,
    type: 'image/png',
  });
  const webManifest = {
    name: 'Patricio Aumedes',
    short_name: 'Aumedes',
    start_url: '/',
    display: 'browser',
    icons: [await icon('icon', 192), await icon('icon', 512)],
  };
  return {
    touchIcon: (await icon('apple-touch-icon', 180)).src,
    manifest: await hashed('site', 'webmanifest', JSON.stringify(webManifest)),
  };
}

await writeFile('build/assets.json', `${JSON.stringify(manifest, null, 2)}\n`);
await copyFile(
  'node_modules/@fontsource-variable/host-grotesk/LICENSE',
  `${OUTPUT}/host-grotesk-OFL.txt`,
);
await copyFile('src/client/_headers', 'build/public/_headers');
