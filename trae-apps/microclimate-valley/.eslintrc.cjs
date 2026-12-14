'use strict';

module.exports = {
  root: true,
  env: { node: true, es2022: true },
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  extends: [ 'eslint:recommended' ],
  ignorePatterns: [
    'dist/', 'web/valley/**', 'web/scene.js',
    'plugin/',
    'package/',
    '.trae/',
    '.trae-app-data/',
    'node_modules/',
  ],
  rules: {
    'no-unused-vars': 'off',
  },
  overrides: [
    {
      files: [ '**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts' ],
      parser: '@typescript-eslint/parser',
      // TypeScript checks names, imports and types via npm run typecheck.
      rules: { 'no-undef': 'off' },
    },
    {
      files: [ 'web/**/*.{js,mjs,ts,tsx}', 'host/**/*.{js,mjs,ts,tsx}' ],
      env: { browser: true },
    },
    { files: [ '**/*.cjs' ], parserOptions: { sourceType: 'script' } },
  ],
};
