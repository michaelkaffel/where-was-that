import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom doesn't scroll.
window.scrollTo = () => undefined;
Element.prototype.scrollIntoView = () => undefined;

// Nor does it lay anything out: every media query is off, as on a phone. A
// test of the wider layout stubs its own.
window.matchMedia = (media) =>
    ({
        media,
        matches: false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});
