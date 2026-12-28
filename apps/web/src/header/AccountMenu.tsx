import * as Popover from '@radix-ui/react-popover';
import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router';
import { KEEP_DEMO_PATH, type SessionUser, signOut } from '../auth/api';
import { useSession } from '../auth/session-context';
import Avatar from '../avatar/Avatar';
import Alert from '../components/Alert';
import FriendsLink from '../friends/FriendsLink';
import { sharedWithMePath } from '../sharing/paths';
import styles from './AccountMenu.module.css';

/** Who is signed in, the way to every page of theirs, and signing out. */
const AccountMenu = ({ user }: { user: SessionUser }) => {
    const { refresh } = useSession();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const close = () => setOpen(false);

    const leave = async () => {
        setLeaving(true);
        setFailed(false);
        const { ok } = await signOut();
        if (ok) {
            // Home first, and drawn at once: this page would send them to
            // sign in again.
            await navigate('/', { flushSync: true });
            await refresh();
        }
        setFailed(!ok);
        setLeaving(false);
    };

    return (
        <Popover.Root
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                setFailed(false);
            }}
        >
            <Popover.Trigger
                aria-label={`Account menu for ${user.name}`}
                className={styles.trigger}
            >
                <span className={styles.ring}>
                    <Avatar
                        id={user.id}
                        name={user.name}
                        avatarKey={user.avatarKey}
                    />
                </span>
            </Popover.Trigger>
            <Popover.Portal>
                <Popover.Content
                    aria-label="Account menu"
                    align="end"
                    sideOffset={4}
                    collisionPadding={16}
                    className={styles.menu}
                >
                    <p className={styles.who}>
                        <strong>{user.name}</strong>
                        <span className={styles.username}>
                            @{user.username}
                        </span>
                    </p>
                    <nav aria-label="Main" className={styles.links}>
                        <NavLink to="/" onClick={close}>
                            Home
                        </NavLink>
                        <FriendsLink onClick={close} />
                        <NavLink to={sharedWithMePath()} end onClick={close}>
                            Shared with me
                        </NavLink>
                        <NavLink to="/settings" onClick={close}>
                            Settings
                        </NavLink>
                        {user.isAdmin === true && (
                            <NavLink to="/admin" onClick={close}>
                                Admin
                            </NavLink>
                        )}
                        {user.isDemo === true && (
                            <NavLink to={KEEP_DEMO_PATH} onClick={close}>
                                Keep this demo
                            </NavLink>
                        )}
                    </nav>
                    {failed && (
                        <Alert tone="error">
                            Couldn’t sign you out. Check your connection and try
                            again.
                        </Alert>
                    )}
                    <button
                        type="button"
                        disabled={leaving}
                        onClick={() => void leave()}
                        className={styles.signOut}
                    >
                        {leaving ? 'Signing out…' : 'Sign out'}
                    </button>
                </Popover.Content>
            </Popover.Portal>
        </Popover.Root>
    );
};

export default AccountMenu;
