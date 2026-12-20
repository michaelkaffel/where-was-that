import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { securityHeaders } from './security-headers-plugin.ts';

// The Cloudflare plugin runs the Worker (cloudflare.config.ts) inside workerd
// during `vite dev`, and `vite build` writes the app and the Worker together to
// .cloudflare/output for `cf deploy`. securityHeaders adds the static assets'
// `_headers` file to the build.
export default defineConfig({
    plugins: [
        react(),
        // A fixed name for the Worker's Vite environment, which otherwise
        // follows the Worker's name and so differs per mode.
        cloudflare({ viteEnvironment: { name: 'worker' } }),
        securityHeaders(),
    ],
    environments: {
        // Source maps for the Worker only: `cf deploy` uploads them, so errors
        // in Workers Logs and Issues point at our TypeScript. The browser
        // bundle gets none, so the app's source isn't published.
        worker: { build: { sourcemap: true } },
    },
});
