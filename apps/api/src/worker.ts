import { deleteExpiredDemos } from './demo/cleanup';
import app from './index';

// The Worker's entry point: the API, and what runs on a schedule (declared in
// apps/web/cloudflare.config.ts). Previews have no schedule.
export default {
    fetch: app.fetch,
    scheduled: async (_controller, env) => {
        await deleteExpiredDemos(env);
    },
} satisfies ExportedHandler<Env>;
