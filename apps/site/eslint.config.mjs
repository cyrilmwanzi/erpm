import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      'dist/**',
      '.output/**',
      '.tanstack/**',
      '.nitro/**',
      'node_modules/**',
      'src/routeTree.gen.ts',
      'public/**',
    ],
  },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      'no-console': ['warn', {allow: ['warn', 'error']}],
      'no-unused-vars': ['error', {argsIgnorePattern: '^_'}],
    },
  },
];
