import type { Notification } from '@wwt/shared';
import { useEffect, useRef } from 'react';
import { useMarkRead } from './queries';

/**
 * Marks what's shown as read, once it's been in view for `afterMs`. They keep
 * their “New” until the list next loads.
 */
export const useReadWhenShown = (
    shown: Notification[] | undefined,
    afterMs = 0,
): void => {
    const { mutate: markRead } = useMarkRead();
    const sent = useRef(new Set<string>());
    // By id, so a render that shows the same ones doesn't start the wait again.
    const unread = (shown ?? [])
        .filter(({ readAt }) => readAt === null)
        .map(({ id }) => id)
        .join(' ');
    useEffect(() => {
        const send = () => {
            const ids = unread
                .split(' ')
                .filter((id) => id !== '' && !sent.current.has(id))
                // The most the API takes at once; a page is fewer.
                .slice(0, 50);
            if (ids.length === 0) return;
            for (const id of ids) sent.current.add(id);
            markRead(ids);
        };
        if (afterMs === 0) {
            send();
            return;
        }
        const timer = setTimeout(send, afterMs);
        return () => clearTimeout(timer);
    }, [unread, afterMs, markRead]);
};
