import { APP_NAME } from '@wwt/shared';
import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import SessionCheck from '../auth/SessionCheck';
import { useSession } from '../auth/session-context';
import AccountDeleted from '../dashboard/AccountDeleted';
import Dashboard from '../dashboard/Dashboard';
import DemoButton from '../demo/DemoButton';
import type { AccountDeletedState } from './Settings';
import styles from './Home.module.css';

type ApiStatus = 'checking' | 'ok' | 'unavailable';

const STATUS_TEXT: Record<ApiStatus, string> = {
    checking: 'Checking the API…',
    ok: 'API ok',
    unavailable: 'API unavailable',
};

// The dashboard. Signed out, it's a placeholder until the landing page (build
// step 9), with the API's status as proof that the one Worker serves both.
const Home = () => {
    const [status, setStatus] = useState<ApiStatus>('checking');
    const { status: sessionStatus, user } = useSession();
    const deleted =
        (useLocation().state as Partial<AccountDeletedState> | null)
            ?.accountDeleted === true;

    // Where a demo lands once it's a real account.
    const kept = useSearchParams()[0].get('kept') === 'demo';

    useEffect(() => {
        document.title = APP_NAME;
        const controller = new AbortController();
        const checkApi = async () => {
            try {
                const res = await fetch('/api/health', {
                    signal: controller.signal,
                });
                setStatus(res.ok ? 'ok' : 'unavailable');
            } catch {
                if (!controller.signal.aborted) setStatus('unavailable');
            }
        };
        void checkApi();
        return () => controller.abort();
    }, []);

    if (user !== null)
        return <Dashboard user={user} kept={kept} deleted={deleted} />;
    return (
        <main className={styles.home}>
            <h1>{APP_NAME}</h1>
            {deleted && <AccountDeleted />}
            <p role="status">{STATUS_TEXT[status]}</p>
            <SessionCheck />
            {sessionStatus === 'ready' && (
                <>
                    <p className={styles.links}>
                        <Link to="/sign-in">Sign in</Link>
                        <Link to="/sign-up">Create an account</Link>
                    </p>
                    <div>
                        <DemoButton inline />
                    </div>
                </>
            )}
        </main>
    );
};

export default Home;
