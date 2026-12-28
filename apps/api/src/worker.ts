import { createDb } from './db';
import { deleteExpiredSignIns } from './db/sign-ins';
import { deleteExpiredDemos } from './demo/cleanup';
import app from './index';

// The Worker's entry point: the API, and what runs on a schedule (declared in
// apps/web/cloudflare.config.ts). Previews have no schedule.
export default {
    fetch: app.fetch,
    scheduled: async (_controller, env) => {
        // Each runs whether or not the other fails.
        const results = await Promise.allSettled([
            deleteExpiredDemos(env),
            deleteExpiredSignIns(createDb(env.DB)),
        ]);
        for (const result of results) {
            if (result.status === 'rejected') console.error(result.reason);
        }
    },
} satisfies ExportedHandler<Env>;
