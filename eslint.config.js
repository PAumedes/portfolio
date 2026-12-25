import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

/** An import path that goes through one of these folders. */
function folders(names) {
  return `(^|/)(${names})(/|$)`;
}

/** An import path that resolves to src/index.ts. */
const ENTRY_POINT = '(^|/)index(\\.[jt]sx?)?$|(^|/)\\.\\./?$';

function layer(name, patterns) {
  return {
    files: [`src/${name}/**`],
    rules: { '@typescript-eslint/no-restricted-imports': ['error', { patterns }] },
  };
}

export default defineConfig(
  globalIgnores([
    'dist/',
    'build/',
    'test-results/',
    'playwright-report/',
    '.wrangler/',
    'docs/',
    'worker-configuration.d.ts',
  ]),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        project: [
          './tsconfig.json',
          './tsconfig.client.json',
          './tsconfig.node.json',
          './tsconfig.scripts.json',
          './tsconfig.browser.json',
        ],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },

  // Layer rules (docs/ARCHITECTURE.md): dependencies point inwards.
  {
    // A dynamic import or an `import()` type would slip past the import rules below.
    files: ['src/{domain,data,web,admin,client}/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression', message: 'Import statically, so the layer rules apply.' },
        { selector: 'TSImportType', message: 'Use import type, so the layer rules apply.' },
      ],
    },
  },
  layer('domain', [
    { regex: '^(?!\\./)|/\\.\\.(/|$)', message: 'domain/ imports only from domain/.' },
  ]),
  layer('data', [
    { regex: folders('web|admin|media|client'), message: 'data/ may use domain/ only.' },
    { regex: '^cloudflare:', message: 'data/ is handed its bindings.' },
    { regex: ENTRY_POINT, message: 'Nothing imports the entry point.' },
  ]),
  layer('web', [
    {
      regex: folders('data'),
      allowTypeImports: true,
      message: 'web/ may import types from data/, not code: index.ts wires it in.',
    },
    { regex: folders('media|admin'), message: 'web/ does not reach into media/ or admin/.' },
    { regex: '^cloudflare:', message: 'web/ does not reach Cloudflare directly.' },
    { regex: ENTRY_POINT, message: 'Nothing imports the entry point.' },
  ]),
  {
    files: ['src/{web,admin}/**'],
    rules: {
      '@typescript-eslint/no-restricted-types': [
        'error',
        {
          types: {
            D1Database: 'Storage belongs to data/.',
            R2Bucket: 'Storage belongs to media/.',
            Env: 'Bindings are wired in index.ts.',
          },
        },
      ],
    },
  },

  layer('admin', [
    {
      regex: folders('data|media'),
      allowTypeImports: true,
      message: 'admin/ may import types from data/ and media/, not code: index.ts wires it in.',
    },
    { regex: folders('client'), message: 'admin/ does not reach into client/.' },
    { regex: '^cloudflare:', message: 'admin/ does not reach Cloudflare directly.' },
    { regex: ENTRY_POINT, message: 'Nothing imports the entry point.' },
  ]),
  layer('client', [
    { regex: '^(?!\\./)', message: 'client/ is bundled for the browser and stands alone.' },
  ]),

  {
    // The script of the admin runs the rules and says the texts that the server does.
    files: ['src/client/admin/**'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!\\./[\\w-]+$|\\.\\./\\.\\./domain/[\\w-]+$|\\.\\./\\.\\./admin/words$)',
              message: 'client/admin/ may use itself, domain/ and admin/words.ts.',
            },
          ],
        },
      ],
    },
  },

  layer('media', [
    { regex: folders('web|admin|data|client'), message: 'media/ may use domain/ only.' },
    { regex: '^cloudflare:', message: 'media/ is handed its bindings.' },
    { regex: ENTRY_POINT, message: 'Nothing imports the entry point.' },
  ]),

  // Every test runs, every time.
  {
    files: ['test/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'MemberExpression[property.name=/^(only|skip|skipIf|runIf|todo)$/]',
          message: 'No focused, skipped or pending tests.',
        },
        {
          selector:
            'CallExpression[callee.name=/^(it|test|describe)$/] > ObjectExpression > Property[key.name=/^(only|skip|todo)$/]',
          message: 'No focused, skipped or pending tests.',
        },
        {
          selector: 'CallExpression[callee.name="skip"]',
          message: 'No focused, skipped or pending tests.',
        },
      ],
    },
  },
);
