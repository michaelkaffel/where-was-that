import { APP_NAME } from '@wwt/shared';
import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { listSignInMethods, type SignInMethod } from '../auth/api';
import { googleMessageFor, messageFor } from '../auth/messages';
import SessionCheck from '../auth/SessionCheck';
import { useSession } from '../auth/session-context';
import Alert from '../components/Alert';
import DeleteSection from '../settings/DeleteSection';
import EmailSection from '../settings/EmailSection';
import GoogleSection from '../settings/GoogleSection';
import PasswordSection from '../settings/PasswordSection';
import {
    forgetPendingEmail,
    readPendingEmail,
} from '../settings/pending-email';
import ProfileSection from '../settings/ProfileSection';
import styles from '../settings/Settings.module.css';

/** State passed home after deleting, for its notice. */
export type AccountDeletedState = { accountDeleted: true };

type Notice = { tone: 'success' | 'error' | 'info'; text: string };

/**
 * The notice after an email-change link. Both links return here, so the
 * change this tab started (see pending-email.ts) tells them apart: once the
 * account's email is the new one, the confirmation was opened; before, the
 * approval. A link opened elsewhere gets wording that fits either.
 */
const emailNotice = (email: string, pending: string | null): Notice => {
    if (pending === email) {
        return { tone: 'success', text: `Your email is now ${email}.` };
    }
    if (pending !== null) {
        return {
            tone: 'info',
            text: `Thanks for approving. We’ve sent a link to ${pending}: open it to finish the change.`,
        };
    }
    return {
        tone: 'info',
        text: 'Thanks. If that was the approval link, check your new address for one more link. If it was the confirmation, your email below is already updated.',
    };
};

/**
 * What a return to this page says: from an email-change link
 * (`?email=link`), a Google link (`?google=linked|failed`), each with
 * `&error=` on failure.
 */
const noticeFor = (
    params: URLSearchParams,
    email: string,
    pendingEmail: string | null,
): Notice | null => {
    const error = params.get('error');
    if (params.get('google') === 'failed') {
        return { tone: 'error', text: googleMessageFor(error ?? '') };
    }
    if (params.get('google') === 'linked') {
        return { tone: 'success', text: 'Google is linked to your account.' };
    }
    if (params.has('email')) {
        return error === null
            ? emailNotice(email, pendingEmail)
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
    // Read once, so the notice stays after the change is forgotten below.
    const [pendingEmail] = useState(readPendingEmail);
    const emailChanged =
        params.has('email') &&
        !params.has('error') &&
        user !== null &&
        user.email === pendingEmail;

    const [methods, setMethods] = useState<SignInMethod[] | null>(null);
    const [loadError, setLoadError] = useState(false);
    // Bumped to load the ways to sign in again, as after unlinking Google.
    const [reloads, setReloads] = useState(0);

    useEffect(() => {
        document.title = `Settings · ${APP_NAME}`;
    }, []);

    // The change is finished: nothing is pending any more.
    useEffect(() => {
        if (emailChanged) forgetPendingEmail();
    }, [emailChanged]);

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

    // Not signed out, as far as anyone knows: don't send them to sign in.
    if (status !== 'ready') {
        return (
            <div className={styles.page}>
                <main className={styles.main}>
                    <h1 className={styles.title}>Settings</h1>
                    <SessionCheck />
                </main>
            </div>
        );
    }
    if (user === null) {
        const here = `${location.pathname}${location.search}`;
        return (
            <Navigate
                to={`/sign-in?redirect=${encodeURIComponent(here)}`}
                replace
            />
        );
    }

    const notice = noticeFor(params, user.email, pendingEmail);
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
