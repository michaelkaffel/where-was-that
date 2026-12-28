import { Link } from 'react-router';
import { useSession } from '../auth/session-context';
import Logo from '../brand/Logo';
import NotificationsLink from '../notifications/NotificationsLink';
import AccountMenu from './AccountMenu';
import styles from './SiteHeader.module.css';

/**
 * The slim bar on top of every signed-in page, which stays there as the page
 * scrolls (DESIGN.md, Brand kit). The logo leads home.
 */
const SiteHeader = () => {
    const { user } = useSession();
    return (
        <header className={styles.header}>
            <Link to="/" className={styles.brand}>
                <Logo />
            </Link>
            {user !== null && (
                <div className={styles.actions}>
                    <NotificationsLink />
                    <AccountMenu user={user} />
                </div>
            )}
        </header>
    );
};

export default SiteHeader;
