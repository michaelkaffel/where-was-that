import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

// The Cloudflare plugin runs the Worker (cloudflare.config.ts) inside workerd
// during `vite dev`, and `vite build` writes the app and the Worker together to
// .cloudflare/output for `cf deploy`.
export default defineConfig({
    plugins: [cloudflare()],
});
