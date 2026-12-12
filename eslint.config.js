import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'playwright-report/**', 'test-results/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_' }], eqeqeq: 'error', 'prefer-const': 'error' },
  },
  {
    // The engine imports nothing outside js/engine/, so it can carry over into any redesign.
    files: ['js/engine/**/*.js'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['../../*', '../app*', '../content*', '../data/*', '../practice/*', '**/data/**', '**/practice/**'], message: 'js/engine must not import from outside js/engine/. See AGENTS.md.' },
      ] }],
    },
  },
  {
    // Data and practice layers must use the engine's public API only.
    files: ['js/data/**/*.js', 'js/practice/**/*.js', 'js/app.js'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['**/engine/*', '!**/engine/index.js'], message: 'Import the engine from js/engine/index.js only.' },
      ] }],
    },
  },
];
