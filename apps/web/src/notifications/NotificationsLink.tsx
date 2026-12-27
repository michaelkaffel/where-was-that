import { Link } from 'react-router';
import { useSession } from '../auth/session-context';
import styles from './notifications.module.css';
import { useUnreadCount } from './queries';

/** Room for two digits; beyond that, the exact number hardly matters. */
const MOST_SHOWN = 99;

/** The bell in the header, with how many notifications are unread. */
const NotificationsLink = () => {
    const { user } = useSession();
    const unread = useUnreadCount(user !== null);
    if (user === null) return null;
    return (
        <Link
            to="/notifications"
            aria-label={
                unread === 0
                    ? 'Notifications'
                    : `Notifications (${unread} unread)`
            }
            className={styles.bell}
        >
            <svg
                viewBox="0 0 24 24"
                width="24"
                height="24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <path d="M6 9.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5Z" />
                <path d="M10 19.5a2.2 2.2 0 0 0 4 0" />
            </svg>
            {unread > 0 && (
                <span aria-hidden="true" className={styles.badge}>
                    {unread > MOST_SHOWN ? `${MOST_SHOWN}+` : unread}
                </span>
            )}
        </Link>
    );
};

export default NotificationsLink;
