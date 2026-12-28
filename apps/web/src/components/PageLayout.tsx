import { APP_NAME } from '@wwt/shared';
import { type ReactNode, useEffect } from 'react';
import { Link } from 'react-router';
import { useSession } from '../auth/session-context';
import Avatar from '../avatar/Avatar';
import Logo from '../brand/Logo';
import NotificationsLink from '../notifications/NotificationsLink';
import styles from './PageLayout.module.css';

type Props = {
    /** The page's heading, and its name in the browser tab. */
    title: string;
    /** For a table, which needs more than a column of text does. */
    wide?: boolean;
    children: ReactNode;
};

/** A signed-in page: the brand header over one column. */
const PageLayout = ({ title, wide = false, children }: Props) => {
    const { user } = useSession();
    useEffect(() => {
        document.title = `${title} · ${APP_NAME}`;
    }, [title]);
    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <Link to="/" className={styles.brand}>
                    <Logo />
                </Link>
                <nav aria-label="Main" className={styles.headerLinks}>
                    <Link to="/" className={styles.headerLink}>
                        Back home
                    </Link>
                    <NotificationsLink />
                    {user !== null && (
                        <Link
                            to="/settings"
                            aria-label="Your account"
                            className={styles.account}
                        >
                            <Avatar
                                id={user.id}
                                name={user.name}
                                avatarKey={user.avatarKey}
                            />
                        </Link>
                    )}
                </nav>
            </header>
            <main className={wide ? styles.wide : styles.main}>
                <h1 className={styles.title}>{title}</h1>
                {children}
            </main>
        </div>
    );
};

export default PageLayout;
