import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

// Component tests run in jsdom. Kept apart from vite.config.ts so tests don't
// start the Worker; the API has its own tests in apps/api.
export default defineConfig({
    plugins: [react()],
    test: {
        environment: 'jsdom',
        // Other styles are left out; color.test.ts reads this one.
        css: { include: [/tokens\.css/] },
        setupFiles: ['./src/test/setup.ts'],
        // e2e/ holds Playwright's tests, which run in real browsers.
        exclude: [...configDefaults.exclude, 'e2e/**'],
    },
});
