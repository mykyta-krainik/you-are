import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import tseslint from 'typescript-eslint';

const layer = (type) => ({ to: { element: { type } } });
const layers = (...types) => types.map(layer);
const entryFile = { file: { categories: 'entry' } };
const packages = (...sources) => ({ to: { module: { origin: 'external', source: sources } } });

export default tseslint.config(
  { ignores: ['src/repositories/migrations/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'import/resolver': { typescript: { project: './tsconfig.json' }, node: true },
      'boundaries/flag-as-external': { customSourcePatterns: ['@you-are/*'] },
      'boundaries/files': [{ pattern: 'src/*.ts', category: 'entry' }],
      'boundaries/elements': [
        { type: 'routes', pattern: 'src/routes' },
        { type: 'services', pattern: 'src/services' },
        { type: 'domain', pattern: 'src/domain' },
        { type: 'repositories', pattern: 'src/repositories' },
        { type: 'integrations', pattern: 'src/integrations' },
      ],
    },
    rules: {
      'boundaries/no-unknown-files': 'error',
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          checkAllOrigins: true,
          policies: [
            {
              from: entryFile,
              allow: [{ to: entryFile }, ...layers('routes', 'services', 'repositories', 'integrations', 'domain')],
            },
            { from: { element: { type: 'routes' } }, allow: layers('routes', 'services', 'domain') },
            { from: { element: { type: 'services' } }, allow: layers('services', 'repositories', 'integrations', 'domain') },
            { from: { element: { type: 'repositories' } }, allow: layers('repositories', 'domain') },
            { from: { element: { type: 'integrations' } }, allow: layers('integrations', 'domain') },
            { from: { element: { type: 'domain' } }, allow: layer('domain') },

            {
              from: [entryFile, ...['routes', 'services', 'repositories', 'integrations'].map((type) => ({ element: { type } }))],
              allow: { to: { module: { origin: 'core' } } },
            },
            { allow: packages('@you-are/shared', 'zod', 'vitest') },
            { from: { element: { type: 'routes' } }, allow: packages('fastify', '@fastify/*') },
            { from: { element: { type: 'repositories' } }, allow: packages('drizzle-orm', 'postgres') },
            { from: { element: { type: 'integrations' } }, allow: packages('ai', '@ai-sdk/*', '@openrouter/*') },
          ],
        },
      ],
    },
  },
);
