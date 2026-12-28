import { Link } from 'react-router';
import { useSession } from '../auth/session-context';
import Logo from '../brand/Logo';
import NotificationsLink from '../notifications/NotificationsLink';
import AccountMenu from './AccountMenu';
import styles from './SiteHeader.module.css';

type Props = {
    /** Over what fills the page, with no bar until it's scrolled. */
    floating?: boolean;
    scrolled?: boolean;
};

/**
 * The slim bar on top of every signed-in page, which stays there as the page
 * scrolls (DESIGN.md, Brand kit). The logo leads home. A floating one is the
 * same element throughout, so an open menu survives the bar coming and going.
 */
const SiteHeader = ({ floating = false, scrolled = false }: Props) => {
    const { user } = useSession();
    return (
        <header
            className={floating ? styles.floating : styles.header}
            data-scrolled={scrolled || undefined}
        >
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
