import { useCallback, useLayoutEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';

/**
 * The place picked on the map or in the list, kept in the address as
 * `?place=<id>`, so coming back from its page finds it still picked. The one
 * picked last replaces it there: Back leaves the page.
 */
export const useSelectedPlace = () => {
    const [params, setParams] = useSearchParams();
    /** The pin or row it was picked from, which closing goes back to. */
    const opener = useRef<HTMLElement | null>(null);

    // The router's setter is a new one after each change, and the map would
    // draw every pin again for it.
    const latest = useRef(setParams);
    useLayoutEffect(() => {
        latest.current = setParams;
    }, [setParams]);
    const change = useCallback(
        (id: string | null) =>
            latest.current(
                (current) => {
                    const changed = new URLSearchParams(current);
                    if (id === null) changed.delete('place');
                    else changed.set('place', id);
                    return changed;
                },
                { replace: true },
            ),
        [],
    );
    const select = useCallback(
        (id: string, from: HTMLElement) => {
            opener.current = from;
            change(id);
        },
        [change],
    );
    const clear = useCallback(() => {
        opener.current = null;
        change(null);
    }, [change]);
    const close = useCallback(() => {
        opener.current?.focus({ preventScroll: true });
        clear();
    }, [clear]);

    return { id: params.get('place'), opener, select, clear, close };
};
