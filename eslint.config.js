import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'dist-web/', 'release/', 'node_modules/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        document: 'readonly',
        window: 'readonly',
        navigator: 'readonly',
        chrome: 'readonly',
      },
    },
    rules: {
      // Mail-derived text must never reach the DOM as HTML.
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Use textContent. Mail data is untrusted.' },
        { property: 'outerHTML', message: 'Use textContent. Mail data is untrusted.' },
        { property: 'insertAdjacentHTML', message: 'Build nodes with createElement.' },
        { object: 'document', property: 'write', message: 'Not allowed.' },
      ],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      // Production code must not log addresses or headers.
      'no-console': 'error',
    },
  },
);
