import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Component tests run in jsdom. Kept apart from vite.config.ts so tests don't
// start the Worker; the API has its own tests in apps/api.
export default defineConfig({
    plugins: [react()],
    test: {
        environment: 'jsdom',
    },
});
