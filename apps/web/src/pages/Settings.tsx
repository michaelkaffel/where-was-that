import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
    KEEP_DEMO_PATH,
    listSignInMethods,
    type SignInMethod,
} from '../auth/api';
import { googleMessageFor, messageFor } from '../auth/messages';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import Alert from '../components/Alert';
import PageLayout from '../components/PageLayout';
import { POLICY_TITLE } from '../policy/policy';
import PolicyLink from '../policy/PolicyLink';
import BlockedSection from '../settings/BlockedSection';
import DeleteSection from '../settings/DeleteSection';
import EmailSection from '../settings/EmailSection';
import GoogleSection from '../settings/GoogleSection';
import PasswordSection from '../settings/PasswordSection';
import {
    forgetPendingEmail,
    readPendingEmail,
} from '../settings/pending-email';
import ProfileSection from '../settings/ProfileSection';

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
    const { user, refresh } = useSession();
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

    // The change is finished: nothing is pending any more.
    useEffect(() => {
        if (emailChanged) forgetPendingEmail();
    }, [emailChanged]);

    useEffect(() => {
        if (user === null || user.isDemo === true) return;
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

    if (user === null) return <SignInGate title="Settings" />;

    const policy = (
        <p>
            <PolicyLink section="privacy">{POLICY_TITLE}</PolicyLink>
        </p>
    );

    // A demo has no email, password or Google link to change.
    if (user.isDemo === true) {
        return (
            <PageLayout title="Settings">
                <Alert tone="info">
                    This is a demo, so there’s no email, password or Google
                    login to set.{' '}
                    <Link to={KEEP_DEMO_PATH}>
                        Create an account to keep this
                    </Link>
                </Alert>
                <ProfileSection user={user} onSaved={refresh} />
                <BlockedSection />
                {policy}
            </PageLayout>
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
        <PageLayout title="Settings">
            {notice !== null && <Alert tone={notice.tone}>{notice.text}</Alert>}
            <ProfileSection user={user} onSaved={refresh} />
            <EmailSection email={user.email} />
            <BlockedSection />
            {loadError ? (
                <Alert tone="error">
                    Couldn’t load your sign-in settings. Reload the page to try
                    again.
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
                            reauthenticated={params.get('reauth') === 'delete'}
                            onDeleted={onDeleted}
                        />
                    </>
                )
            )}
            {policy}
        </PageLayout>
    );
};

export default Settings;
