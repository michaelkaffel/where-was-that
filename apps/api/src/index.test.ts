import { apiErrorSchema } from '@wwt/shared';
import { describe, expect, it } from 'vitest';
import app from './index';

describe('GET /api/health', () => {
    it('answers ok', async () => {
        const res = await app.request('/api/health');
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ status: 'ok' });
    });
});

describe('unknown routes', () => {
    it('answer 404 with a JSON error in the shared shape', async () => {
        const res = await app.request('/api/nowhere');
        expect(res.status).toBe(404);
        const body = apiErrorSchema.parse(await res.json());
        expect(body.error.code).toBe('not_found');
    });

    it('include paths outside /api', async () => {
        const res = await app.request('/health');
        expect(res.status).toBe(404);
    });
});
