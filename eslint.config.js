import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default defineConfig(
    {
        // .cloudflare/ holds generated types, build output and local state.
        ignores: ['**/dist/', '**/coverage/', '**/.cloudflare/'],
    },
    js.configs.recommended,
    tseslint.configs.recommendedTypeChecked,
    {
        languageOptions: {
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
            },
        },
    },
    {
        // The React app: hooks rules, and Fast Refresh needs each file to
        // export components only.
        files: ['apps/web/src/**/*.{ts,tsx}'],
        extends: [
            reactHooks.configs.flat['recommended-latest'],
            reactRefresh.configs.vite,
        ],
        languageOptions: { globals: globals.browser },
    },
    {
        // Plain JS config files belong to no tsconfig, so skip type-aware rules.
        files: ['**/*.js'],
        extends: [tseslint.configs.disableTypeChecked],
        languageOptions: { globals: globals.node },
    },
);
