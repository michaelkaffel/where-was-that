import { useLocation } from 'react-router';
import { useSession } from '../auth/session-context';
import BellDropdown from './BellDropdown';
import BellLink from './BellLink';
import { useUnreadCount } from './queries';

/** The header's bell, for anyone signed in. */
const NotificationsLink = () => {
    const { user } = useSession();
    const { pathname } = useLocation();
    const unread = useUnreadCount(user !== null);
    if (user === null) return null;
    // The page already shows what the dropdown would.
    return pathname === '/notifications' ? (
        <BellLink unread={unread} />
    ) : (
        <BellDropdown unread={unread} />
    );
};

export default NotificationsLink;
