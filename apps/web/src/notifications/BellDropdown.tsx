import * as Popover from '@radix-ui/react-popover';
import { type MouseEvent, useRef } from 'react';
import BellLink from './BellLink';
import LatestNotifications from './LatestNotifications';
import styles from './notifications.module.css';
import { useHoverOpen } from './useHoverOpen';

/**
 * The bell, with the latest notifications in a dropdown (DESIGN.md, Friends
 * and sharing). A mouse's hover opens it; clicking or tapping the bell goes to
 * the page. The keyboard has a button of its own, which shows when it's
 * reached.
 */
const BellDropdown = ({ unread }: { unread: number }) => {
    const { open, setOpen, hoverProps } = useHoverOpen();
    // Hovering leaves the keyboard's focus where it was, on opening and closing.
    const movesFocus = useRef(false);
    const keepFocus = (event: Event) => {
        if (!movesFocus.current) event.preventDefault();
    };

    return (
        <Popover.Root
            open={open}
            onOpenChange={(next) => {
                if (next) movesFocus.current = true;
                setOpen(next);
            }}
        >
            <span
                className={styles.bellArea}
                onPointerEnter={(event) => {
                    if (!open) movesFocus.current = false;
                    hoverProps.onPointerEnter(event);
                }}
                onPointerLeave={hoverProps.onPointerLeave}
            >
                <Popover.Anchor asChild>
                    <span className={styles.bellAnchor}>
                        <BellLink
                            unread={unread}
                            onClick={() => setOpen(false)}
                        />
                    </span>
                </Popover.Anchor>
                <Popover.Trigger
                    aria-label="Show the latest notifications"
                    className={styles.keyboardOpen}
                >
                    <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="m6 9 6 6 6-6" />
                    </svg>
                </Popover.Trigger>
                <Popover.Portal>
                    <Popover.Content
                        aria-label="Latest notifications"
                        align="end"
                        sideOffset={4}
                        collisionPadding={16}
                        onOpenAutoFocus={keepFocus}
                        onCloseAutoFocus={keepFocus}
                        onClick={(event: MouseEvent) => {
                            // Following a link leaves it behind.
                            if ((event.target as Element).closest('a')) {
                                movesFocus.current = false;
                                setOpen(false);
                            }
                        }}
                        className={styles.dropdown}
                    >
                        <LatestNotifications />
                    </Popover.Content>
                </Popover.Portal>
            </span>
        </Popover.Root>
    );
};

export default BellDropdown;
