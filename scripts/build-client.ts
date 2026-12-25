/**
 * Bundles the browser code, the stylesheet and the font into build/public, with hashed names,
 * and records those names in build/assets.json for the Worker.
 */
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { build, type Plugin } from 'esbuild';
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

const manifest = {
  ...Object.fromEntries(
    Object.entries(ENTRIES).map(([name, path]) => [name, outputOf((input) => input === path)]),
  ),
  font: outputOf((input) => input.endsWith('.woff2')),
};

await writeFile('build/assets.json', `${JSON.stringify(manifest, null, 2)}\n`);
await copyFile(
  'node_modules/@fontsource-variable/host-grotesk/LICENSE',
  `${OUTPUT}/host-grotesk-OFL.txt`,
);
await copyFile('src/client/_headers', 'build/public/_headers');
