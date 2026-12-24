import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['dist/', '.wrangler/', 'docs/', 'worker-configuration.d.ts']),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.json', './tsconfig.node.json'],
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
    files: ['src/domain/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [{ regex: '^(?!\\./)', message: 'domain/ imports only from domain/.' }],
        },
      ],
    },
  },
  {
    files: ['src/data/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/web/**', '**/admin/**', '**/media/**'],
              message: 'data/ may use domain/ only.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/web/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/media/**', '**/admin/**', 'cloudflare:*'],
              message: 'web/ does not reach Cloudflare storage directly; index.ts wires it in.',
            },
          ],
        },
      ],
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
);
