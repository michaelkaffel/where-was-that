import { APP_NAME, DEMO_HOURS } from '@wwt/shared';
import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import ActivityPane from '../activity/ActivityPane';
import { KEEP_DEMO_PATH, signOut } from '../auth/api';
import Avatar from '../avatar/Avatar';
import SessionCheck from '../auth/SessionCheck';
import { useSession } from '../auth/session-context';
import CategoryLinks from '../categories/CategoryLinks';
import Alert from '../components/Alert';
import ButtonLink from '../components/ButtonLink';
import DemoButton from '../demo/DemoButton';
import FriendsLink from '../friends/FriendsLink';
import FriendsPane from '../friends/FriendsPane';
import NotificationsLink from '../notifications/NotificationsLink';
import { addPlacePath } from '../places/paths';
import PlacesMap from '../places/PlacesMap';
import RecentPlaces from '../places/RecentPlaces';
import { sharedWithMePath } from '../sharing/paths';
import type { AccountDeletedState } from './Settings';
import styles from './Home.module.css';

type ApiStatus = 'checking' | 'ok' | 'unavailable';

const STATUS_TEXT: Record<ApiStatus, string> = {
    checking: 'Checking the API…',
    ok: 'API ok',
    unavailable: 'API unavailable',
};

// The dashboard (DESIGN.md, Dashboard): the map, then the panes. Its header is
// a placeholder until the redesign (build step 9), and so is the API's status,
// proof that the app and the API are served together by the one Worker.
const Home = () => {
    const [status, setStatus] = useState<ApiStatus>('checking');
    const { status: sessionStatus, user, refresh } = useSession();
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

    const leave = async () => {
        await signOut();
        await refresh();
    };

    return (
        <main className={styles.home}>
            <h1>{APP_NAME}</h1>
            {deleted && (
                <Alert tone="info">
                    Your account and everything in it have been deleted.
                </Alert>
            )}
            <p role="status">{STATUS_TEXT[status]}</p>
            <SessionCheck />
            {sessionStatus === 'ready' &&
                (user === null ? (
                    <>
                        <p className={styles.links}>
                            <Link to="/sign-in">Sign in</Link>
                            <Link to="/sign-up">Create an account</Link>
                        </p>
                        <div>
                            <DemoButton inline />
                        </div>
                    </>
                ) : (
                    <p className={styles.links}>
                        <Avatar
                            id={user.id}
                            name={user.name}
                            avatarKey={user.avatarKey}
                        />
                        <span>
                            Signed in as {user.name} (@{user.username})
                        </span>
                        <NotificationsLink />
                        <FriendsLink />
                        <Link to={sharedWithMePath()}>Shared with me</Link>
                        <Link to="/settings">Settings</Link>
                        {user.isAdmin === true && (
                            <Link to="/admin">Admin</Link>
                        )}
                        <button type="button" onClick={() => void leave()}>
                            Sign out
                        </button>
                    </p>
                ))}
            {user?.isDemo === true && (
                <Alert tone="info">
                    This is your own demo, with sample places and friends.
                    Change anything you like: nobody else sees it, and it lasts
                    up to {DEMO_HOURS} hours, or until you close your browser.{' '}
                    <Link to={KEEP_DEMO_PATH}>
                        Create an account to keep this
                    </Link>
                </Alert>
            )}
            {kept && user !== null && user.isDemo !== true && (
                <Alert tone="success">
                    Your account is ready. Everything you added is here, and the
                    sample places are gone.
                </Alert>
            )}
            {user !== null && (
                <>
                    <div>
                        <ButtonLink to={addPlacePath()}>Add a place</ButtonLink>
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
    );
};

export default Home;
