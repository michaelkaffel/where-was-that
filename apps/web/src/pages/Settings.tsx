import { APP_NAME } from '@wwt/shared';
import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { listSignInMethods, type SignInMethod } from '../auth/api';
import { googleMessageFor, messageFor } from '../auth/messages';
import { useSession } from '../auth/session-context';
import Alert from '../components/Alert';
import DeleteSection from '../settings/DeleteSection';
import EmailSection from '../settings/EmailSection';
import GoogleSection from '../settings/GoogleSection';
import PasswordSection from '../settings/PasswordSection';
import ProfileSection from '../settings/ProfileSection';
import styles from '../settings/Settings.module.css';

/** State passed home after deleting, for its notice. */
export type AccountDeletedState = { accountDeleted: true };

type Notice = { tone: 'success' | 'error' | 'info'; text: string };

/**
 * What a return to this page says: from an email-change link
 * (`?email=link`), a Google link (`?google=linked|failed`), each with
 * `&error=` on failure.
 */
const noticeFor = (params: URLSearchParams): Notice | null => {
    const error = params.get('error');
    if (params.get('google') === 'failed') {
        return { tone: 'error', text: googleMessageFor(error ?? '') };
    }
    if (params.get('google') === 'linked') {
        return { tone: 'success', text: 'Google is linked to your account.' };
    }
    if (params.has('email')) {
        return error === null
            ? {
                  tone: 'info',
                  text: 'Thanks. If you approved a change, we’ve sent a link to the new address: open it to finish. The email below is your current one.',
              }
            : { tone: 'error', text: messageFor(error) };
    }
    return null;
};

/** The signed-in user's account settings (DESIGN.md, Account settings). */
const Settings = () => {
    const { status, user, refresh } = useSession();
    const location = useLocation();
    const navigate = useNavigate();
    const params = new URLSearchParams(location.search);
    const notice = noticeFor(params);

    const [methods, setMethods] = useState<SignInMethod[] | null>(null);
    const [loadError, setLoadError] = useState(false);
    // Bumped to load the ways to sign in again, as after unlinking Google.
    const [reloads, setReloads] = useState(0);

    useEffect(() => {
        document.title = `Settings · ${APP_NAME}`;
    }, []);

    useEffect(() => {
        if (user === null) return;
        let active = true;
        const load = async () => {
            try {
                const current = await listSignInMethods();
                if (!active) return;
                setMethods(current);
                setLoadError(false);
            } catch {
                if (active) setLoadError(true);
            }
        };
        void load();
        return () => {
            active = false;
        };
    }, [user, reloads]);

    const reloadMethods = useCallback(() => {
        setReloads((count) => count + 1);
        return Promise.resolve();
    }, []);

    if (status === 'loading') return null;
    if (user === null) {
        const here = `${location.pathname}${location.search}`;
        return (
            <Navigate
                to={`/sign-in?redirect=${encodeURIComponent(here)}`}
                replace
            />
        );
    }

    const hasPassword =
        methods?.some((method) => method.providerId === 'credential') ?? false;
    const googleId =
        methods?.find((method) => method.providerId === 'google')?.id ?? null;

    const onDeleted = async () => {
        const state: AccountDeletedState = { accountDeleted: true };
        await navigate('/', { replace: true, state });
        await refresh();
    };

    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <Link to="/" className={styles.brand}>
                    {APP_NAME}
                </Link>
                <Link to="/" className={styles.headerLink}>
                    Back home
                </Link>
            </header>
            <main className={styles.main}>
                <h1 className={styles.title}>Settings</h1>
                {notice !== null && (
                    <Alert tone={notice.tone}>{notice.text}</Alert>
                )}
                <ProfileSection user={user} onSaved={refresh} />
                <EmailSection email={user.email} />
                {loadError ? (
                    <Alert tone="error">
                        Couldn’t load your sign-in settings. Reload the page to
                        try again.
                    </Alert>
                ) : (
                    methods !== null && (
                        <>
                            <PasswordSection
                                email={user.email}
                                hasPassword={hasPassword}
                            />
                            <GoogleSection
                                googleId={googleId}
                                hasPassword={hasPassword}
                                onUnlinked={reloadMethods}
                            />
                            <DeleteSection
                                hasPassword={hasPassword}
                                reauthenticated={
                                    params.get('reauth') === 'delete'
                                }
                                onDeleted={onDeleted}
                            />
                        </>
                    )
                )}
            </main>
        </div>
    );
};

export default Settings;
