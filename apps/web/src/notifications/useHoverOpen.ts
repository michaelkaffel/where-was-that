import { type PointerEvent, useEffect, useRef, useState } from 'react';

/** So passing over it on the way elsewhere doesn't open it. */
const OPEN_AFTER_MS = 150;
/** Time to cross the gap into what opened. */
const CLOSE_AFTER_MS = 250;

/**
 * Opens on a mouse's hover, or when asked by `setOpen`, as for the keyboard.
 * Only what hovering opened closes when the mouse leaves.
 */
export const useHoverOpen = () => {
    const [openedBy, setOpenedBy] = useState<'hover' | 'request' | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);

    const onPointerEnter = ({ pointerType }: PointerEvent) => {
        // A finger's tap follows the link instead.
        if (pointerType !== 'mouse') return;
        clearTimeout(timer.current);
        timer.current = setTimeout(
            () => setOpenedBy((by) => by ?? 'hover'),
            OPEN_AFTER_MS,
        );
    };
    const onPointerLeave = () => {
        clearTimeout(timer.current);
        timer.current = setTimeout(
            () => setOpenedBy((by) => (by === 'hover' ? null : by)),
            CLOSE_AFTER_MS,
        );
    };
    const setOpen = (open: boolean) => {
        clearTimeout(timer.current);
        setOpenedBy(open ? 'request' : null);
    };

    return {
        open: openedBy !== null,
        setOpen,
        hoverProps: { onPointerEnter, onPointerLeave },
    };
};
