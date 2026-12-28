import { APP_NAME } from '@wwt/shared';
import { useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import SessionCheck from '../auth/SessionCheck';
import { useSession } from '../auth/session-context';
import Logo from '../brand/Logo';
import AccountDeleted from '../dashboard/AccountDeleted';
import Dashboard from '../dashboard/Dashboard';
import Landing from '../landing/Landing';
import type { AccountDeletedState } from './Settings';
import styles from './Home.module.css';

/** The dashboard, or signed out, the landing page. */
const Home = () => {
    const { status, user } = useSession();
    const deleted =
        (useLocation().state as Partial<AccountDeletedState> | null)
            ?.accountDeleted === true;

    // Where a demo lands once it's a real account.
    const kept = useSearchParams()[0].get('kept') === 'demo';

    useEffect(() => {
        document.title = APP_NAME;
    }, []);

    if (user !== null) {
        return <Dashboard user={user} kept={kept} deleted={deleted} />;
    }
    if (status === 'ready') {
        return <Landing notice={deleted && <AccountDeleted />} />;
    }
    // Not the landing page yet: they may be signed in.
    return (
        <main className={styles.home}>
            <h1 className={styles.name}>
                <Logo />
            </h1>
            {deleted && <AccountDeleted />}
            <SessionCheck />
        </main>
    );
};

export default Home;
