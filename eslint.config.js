import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import playwright from 'eslint-plugin-playwright';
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
        // XSS guards (DESIGN.md, Request hardening). React escapes what it
        // renders and blocks javascript: URLs; these are the ways around it.
        files: ['apps/web/src/**/*.{ts,tsx}'],
        rules: {
            'no-eval': 'error',
            'no-new-func': 'error',
            'no-script-url': 'error',
            'no-restricted-syntax': [
                'error',
                {
                    selector:
                        "JSXAttribute[name.name='dangerouslySetInnerHTML']",
                    message:
                        'dangerouslySetInnerHTML renders HTML unescaped. Render text and elements instead.',
                },
                {
                    selector:
                        'AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]',
                    message:
                        'Setting innerHTML or outerHTML renders HTML unescaped. Use React, or textContent.',
                },
                {
                    selector:
                        'CallExpression[callee.property.name=/^(insertAdjacentHTML|createContextualFragment)$/]',
                    message:
                        'This parses a string as HTML. Use React, or textContent.',
                },
                {
                    selector:
                        "CallExpression[callee.object.name='document'][callee.property.name=/^write(ln)?$/]",
                    message: 'document.write() renders HTML unescaped.',
                },
                {
                    selector: 'Literal[value=/^\\s*javascript:/i]',
                    message:
                        'javascript: URLs run code; use an onClick handler.',
                },
            ],
        },
    },
    {
        // SQL injection guards (DESIGN.md, SQL safety). Queries go through
        // Drizzle, which sends every value as a bound parameter. These are the
        // ways around that: SQL built from text, and the raw D1 binding.
        files: ['apps/api/**/*.ts'],
        rules: {
            'no-restricted-syntax': [
                'error',
                {
                    selector:
                        "CallExpression[callee.object.name='sql'][callee.property.name='raw']",
                    message:
                        'sql.raw() puts text into SQL unescaped. Interpolate values in an sql`` template instead, which binds them as parameters.',
                },
                {
                    selector:
                        "CallExpression[callee.property.name='identifier']",
                    message:
                        'Pick columns and tables from a fixed allowlist (a zod enum mapped to schema columns), never from input.',
                },
                {
                    selector:
                        "CallExpression[callee.property.name=/^(prepare|exec)$/][callee.object.property.name='DB']",
                    message:
                        'Query D1 through Drizzle (createDb in src/db), not the raw binding: exec() runs SQL text with no parameters.',
                },
                {
                    selector:
                        "CallExpression[callee.property.name=/^(prepare|exec)$/][callee.object.name='DB']",
                    message:
                        'Query D1 through Drizzle (createDb in src/db), not the raw binding: exec() runs SQL text with no parameters.',
                },
                {
                    selector: "MemberExpression[property.name='$client']",
                    message:
                        "Drizzle's $client is the raw D1 binding; query through Drizzle instead.",
                },
            ],
        },
    },
    {
        // End-to-end tests: Playwright's rules catch un-awaited assertions,
        // focused tests and fixed waits.
        files: ['apps/web/e2e/**/*.ts'],
        extends: [playwright.configs['flat/recommended']],
    },
    {
        // Plain JS config files belong to no tsconfig, so skip type-aware rules.
        files: ['**/*.js'],
        extends: [tseslint.configs.disableTypeChecked],
        languageOptions: { globals: globals.node },
    },
);
