import { describe, expect, it } from 'vitest';
import { safeRedirect } from './redirect';

describe('safeRedirect', () => {
    it.each(['/', '/places/123', '/categories/abc?view=map#top'])(
        'keeps a path on this site: %s',
        (path) => {
            expect(safeRedirect(path)).toBe(path);
        },
    );

    it.each([
        null,
        '',
        'https://evil.example',
        '//evil.example',
        '/\\evil.example',
        '\\\\evil.example',
        // The guard must refuse this, so the test has to write it.
        // eslint-disable-next-line no-script-url, no-restricted-syntax
        'javascript:alert(1)',
        '/\tevil',
        'places',
    ])('sends anything else home: %s', (value) => {
        expect(safeRedirect(value)).toBe('/');
    });
});
