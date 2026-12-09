// EpycSolutions Group - ESLint configuration (flat config).
//
// Covers the backend and frontend TypeScript sources. Archived iterations under
// `old/`, build output and the Tauri Rust shell are excluded.
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      'frontend/src-tauri/**',
      'old/**',
      '**/*.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['backend/**/*.ts'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
    },
    rules: {
      // Provider implementations must match the shared interface signature even
      // when a concrete provider does not need a parameter (e.g. the mock's
      // local revoke). Underscore-prefixed arguments are intentionally unused.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
)
