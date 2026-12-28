import { type RefObject, useCallback, useSyncExternalStore } from 'react';

/** Less than this is a nudge, not reading on. */
const AT_TOP = 4;

/**
 * Whether the panel has been scrolled from its top. On a phone the page
 * itself scrolls, and beside a map only the panel does.
 */
export const useScrolled = (panel: RefObject<HTMLElement | null>) => {
    const subscribe = useCallback((onChange: () => void) => {
        // Scrolling doesn't bubble, but can be caught on its way down.
        const options = { capture: true, passive: true };
        window.addEventListener('scroll', onChange, options);
        window.addEventListener('resize', onChange);
        return () => {
            window.removeEventListener('scroll', onChange, options);
            window.removeEventListener('resize', onChange);
        };
    }, []);
    return useSyncExternalStore(
        subscribe,
        () => Math.max(window.scrollY, panel.current?.scrollTop ?? 0) > AT_TOP,
    );
};
