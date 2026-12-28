import { APP_NAME, DEMO_HOURS } from '@wwt/shared';
import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import ActivityPane from '../activity/ActivityPane';
import { KEEP_DEMO_PATH } from '../auth/api';
import SessionCheck from '../auth/SessionCheck';
import { useSession } from '../auth/session-context';
import CategoryLinks from '../categories/CategoryLinks';
import Alert from '../components/Alert';
import ButtonLink from '../components/ButtonLink';
import DemoButton from '../demo/DemoButton';
import FriendsPane from '../friends/FriendsPane';
import SiteHeader from '../header/SiteHeader';
import { addPlacePath } from '../places/paths';
import PlacesMap from '../places/PlacesMap';
import RecentPlaces from '../places/RecentPlaces';
import type { AccountDeletedState } from './Settings';
import styles from './Home.module.css';

type ApiStatus = 'checking' | 'ok' | 'unavailable';

const STATUS_TEXT: Record<ApiStatus, string> = {
    checking: 'Checking the API…',
    ok: 'API ok',
    unavailable: 'API unavailable',
};

// The dashboard (DESIGN.md, Dashboard): the map, then the panes. Signed
// out, it's a placeholder until the landing page (build step 9), with the
// API's status as proof that the one Worker serves both.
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

    return (
        <>
            {user !== null && <SiteHeader />}
            <main className={styles.home}>
                <h1>{user === null ? APP_NAME : 'Your places'}</h1>
                {deleted && (
                    <Alert tone="info">
                        Your account and everything in it have been deleted.
                    </Alert>
                )}
                {user === null && <p role="status">{STATUS_TEXT[status]}</p>}
                <SessionCheck />
                {sessionStatus === 'ready' && user === null && (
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
                {user?.isDemo === true && (
                    <Alert tone="info">
                        This is your own demo, with sample places and friends.
                        Change anything you like: nobody else sees it, and it
                        lasts up to {DEMO_HOURS} hours, or until you close your
                        browser.{' '}
                        <Link to={KEEP_DEMO_PATH}>
                            Create an account to keep this
                        </Link>
                    </Alert>
                )}
                {kept && user !== null && user.isDemo !== true && (
                    <Alert tone="success">
                        Your account is ready. Everything you added is here, and
                        the sample places are gone.
                    </Alert>
                )}
                {user !== null && (
                    <>
                        <div>
                            <ButtonLink to={addPlacePath()}>
                                Add a place
                            </ButtonLink>
                        </div>
                        <CategoryLinks />
                        <PlacesMap />
                        <div className={styles.panes}>
                            <RecentPlaces />
                            <FriendsPane />
                            <ActivityPane userId={user.id} />
                        </div>
                    </>
                )}
            </main>
        </>
    );
};

export default Home;
