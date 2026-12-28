import { type InviteDetails, inviteTokenSchema } from '@wwt/shared';
import { type ReactNode, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { RequestError } from '../api/request';
import { signOut } from '../auth/api';
import AuthLayout from '../auth/AuthLayout';
import styles from '../auth/forms.module.css';
import SessionCheck from '../auth/SessionCheck';
import { useSession } from '../auth/session-context';
import Avatar from '../avatar/Avatar';
import Alert from '../components/Alert';
import Button from '../components/Button';
import ButtonLink from '../components/ButtonLink';
import {
    forgetPendingInvite,
    INVITE_PATH,
    readPendingInvite,
    rememberPendingInvite,
    tokenFromHash,
} from '../friends/pending-invite';
import {
    friendMessage,
    useAcceptInvite,
    useInviteDetails,
} from '../friends/queries';

const HERE = encodeURIComponent(INVITE_PATH);

const Page = ({ title, children }: { title: string; children: ReactNode }) => (
    <AuthLayout title={title}>
        <div className={styles.stack}>{children}</div>
    </AuthLayout>
);

const NoInvite = () => (
    <Page title="This invite link doesn’t work">
        <p>
            It’s already been used, or it’s expired. Ask your friend for a new
            one.
        </p>
        <Link to="/">Go home</Link>
    </Page>
);

/** Who it's from, and the way to say yes: signing in first if need be. */
const Invitation = ({
    token,
    details: { inviter, photo },
}: {
    token: string;
    details: InviteDetails;
}) => {
    const { status, user, refresh } = useSession();
    const navigate = useNavigate();
    const accept = useAcceptInvite();
    const name = inviter.displayName;

    const leaveDemo = async () => {
        await signOut();
        await refresh();
    };

    if (accept.isSuccess) {
        return (
            <Page
                title={
                    accept.data.status === 'accepted'
                        ? `You and ${name} are friends`
                        : `You and ${name} are already friends`
                }
            >
                <p>
                    Each of you chooses which places to share. Nothing is shared
                    until you do.
                </p>
                <ButtonLink to="/friends">See your friends</ButtonLink>
            </Page>
        );
    }
    if (user?.id === inviter.id) {
        return (
            <Page title="This is your own invite link">
                <p>Send it to a friend: it works for one person.</p>
                <Link to="/friends">Your friends</Link>
            </Page>
        );
    }
    return (
        <Page title={`${name} invited you`}>
            <Avatar
                id={inviter.id}
                name={name}
                avatarKey={inviter.avatarKey}
                photo={photo}
                size="large"
            />
            <p>
                {name} (@{inviter.username}) wants to be friends on Where Was
                That, where you keep track of campsites, trails and overlooks,
                and share the ones you choose.
            </p>
            {status !== 'ready' ? (
                <SessionCheck />
            ) : user === null ? (
                <>
                    <ButtonLink to={`/sign-up?redirect=${HERE}`}>
                        Create an account
                    </ButtonLink>
                    <p>
                        Already have one?{' '}
                        <Link to={`/sign-in?redirect=${HERE}`}>Sign in</Link>
                    </p>
                </>
            ) : user.isDemo === true ? (
                <>
                    <p>
                        You’re in a demo, which can’t add real friends. Leave it
                        to accept with an account of your own.
                    </p>
                    <Button onClick={() => void leaveDemo()}>
                        Leave the demo
                    </Button>
                </>
            ) : (
                <>
                    {accept.error !== null && (
                        <Alert tone="error">
                            {friendMessage(accept.error)}
                        </Alert>
                    )}
                    <Button
                        busy={accept.isPending}
                        busyText="Adding…"
                        onClick={() =>
                            accept.mutate(token, {
                                onSuccess: forgetPendingInvite,
                            })
                        }
                    >
                        Become friends
                    </Button>
                    <Button
                        variant="secondary"
                        disabled={accept.isPending}
                        onClick={() => {
                            forgetPendingInvite();
                            void navigate('/', { replace: true });
                        }}
                    >
                        Not now
                    </Button>
                </>
            )}
        </Page>
    );
};

const InviteView = ({ token }: { token: string }) => {
    const { data, error, refetch } = useInviteDetails(token);
    const gone = error instanceof RequestError && error.status === 404;
    useEffect(() => {
        if (gone) forgetPendingInvite();
    }, [gone]);

    if (data !== undefined) return <Invitation token={token} details={data} />;
    if (gone) return <NoInvite />;
    return (
        <Page title="You’re invited">
            {error === null ? (
                <p>Loading…</p>
            ) : (
                <>
                    <Alert tone="error">{friendMessage(error)}</Alert>
                    <Button onClick={() => void refetch()}>Try again</Button>
                </>
            )}
        </Page>
    );
};

/**
 * Where an invite link lands (DESIGN.md, Friends and sharing). The token
 * moves from the address into storage, so signing up can come back to it and
 * it isn't left in the history.
 */
const InvitePage = () => {
    const location = useLocation();
    const state = location.state as { token?: unknown } | null;
    const navigate = useNavigate();
    const opened = tokenFromHash(location.hash);

    useEffect(() => {
        if (opened === null) return;
        rememberPendingInvite(opened);
        void navigate(INVITE_PATH, { replace: true, state: { token: opened } });
    }, [opened, navigate]);

    // In the history entry too, for when storage is blocked.
    const kept = inviteTokenSchema.safeParse(state?.token);
    const token =
        opened ?? (kept.success ? kept.data : null) ?? readPendingInvite();
    return token === null ? (
        <NoInvite />
    ) : (
        <InviteView key={token} token={token} />
    );
};

export default InvitePage;
