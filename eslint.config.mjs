import js from '@eslint/js';
import globals from 'globals';

// Gemini enforces Trusted Types: the content script must never write HTML strings into the page.
const NO_HTML_SINKS = [
  'error',
  { selector: "AssignmentExpression[left.property.name='innerHTML']", message: 'No innerHTML in content scripts (Trusted Types). Use createElement/textContent.' },
  { selector: "AssignmentExpression[left.property.name='outerHTML']", message: 'No outerHTML in content scripts (Trusted Types).' },
  { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: 'No insertAdjacentHTML in content scripts (Trusted Types).' },
  { selector: "CallExpression[callee.object.name='document'][callee.property.name='write']", message: 'No document.write in content scripts.' }
];

export default [
  { ignores: ['node_modules/**', 'dist/**', 'src/vendor/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'dev-extension/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, chrome: 'readonly', module: 'writable' }
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }]
    }
  },
  {
    files: ['src/background/**/*.js'],
    languageOptions: { globals: { ...globals.serviceworker, chrome: 'readonly' } }
  },
  {
    files: ['src/content/**/*.js', 'dev-extension/**/*.js'],
    rules: { 'no-restricted-syntax': NO_HTML_SINKS }
  },
  {
    files: ['tests/**/*.{js,mjs}', 'scripts/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser }
    }
  },
  {
    files: ['tests/test-payloads.js'],
    languageOptions: { sourceType: 'script' }
  }
];
