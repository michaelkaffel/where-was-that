import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { securityHeaders } from './security-headers-plugin.ts';

// The Cloudflare plugin runs the Worker (cloudflare.config.ts) inside workerd
// during `vite dev`, and `vite build` writes the app and the Worker together to
// .cloudflare/output for `cf deploy`. securityHeaders adds the static assets'
// `_headers` file to the build.
export default defineConfig({
    plugins: [react(), cloudflare(), securityHeaders()],
});
