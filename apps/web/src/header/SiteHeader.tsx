import { Link } from 'react-router';
import { useSession } from '../auth/session-context';
import Logo from '../brand/Logo';
import NotificationsLink from '../notifications/NotificationsLink';
import AccountMenu from './AccountMenu';
import styles from './SiteHeader.module.css';

export type BackLink = { to: string; text: string };

type Props = {
    /** Over what fills the page, with no bar until it's scrolled. */
    floating?: boolean;
    scrolled?: boolean;
    /** Beside the logo in a floating one, and on a phone instead of it. */
    back?: BackLink;
};

/**
 * The slim bar on top of every signed-in page, which stays there as the page
 * scrolls (DESIGN.md, Brand kit). The logo leads home. A floating one is the
 * same element throughout, so an open menu survives the bar coming and going.
 */
const SiteHeader = ({ floating = false, scrolled = false, back }: Props) => {
    const { user } = useSession();
    return (
        <header
            className={floating ? styles.floating : styles.header}
            data-scrolled={scrolled || undefined}
            data-back={back !== undefined || undefined}
        >
            <Link to="/" className={styles.brand}>
                <Logo />
            </Link>
            {back !== undefined && (
                <Link to={back.to} className={styles.back}>
                    <svg
                        viewBox="0 0 24 24"
                        width="20"
                        height="20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="m14.5 5-7 7 7 7" />
                    </svg>
                    {back.text}
                </Link>
            )}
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
