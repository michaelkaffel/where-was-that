// Proves Vitest runs in the workspace and in CI. The schema tests replace it
// once the zod foundations land.
import { describe, expect, it } from 'vitest';
import { APP_NAME } from './index';

describe('shared package', () => {
    it('exports the app name', () => {
        expect(APP_NAME).toBe('Where Was That');
    });
});
