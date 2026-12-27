import type { UserSummary } from '@wwt/shared';
import Alert from '../components/Alert';
import Button from '../components/Button';
import friendStyles from '../friends/friends.module.css';
import Person from '../friends/Person';
import { friendMessage, useBlocked, useFriendChange } from '../friends/queries';
import Section from './Section';
import styles from './Settings.module.css';

const BlockedPerson = ({ user }: { user: UserSummary }) => {
    const unblock = useFriendChange('unblock', user.id);
    return (
        // Their photo is for friends only: initials here.
        <Person user={{ ...user, avatarKey: null }}>
            <Button
                variant="secondary"
                inline
                busy={unblock.isPending}
                busyText="Unblocking…"
                aria-label={`Unblock ${user.displayName}`}
                onClick={() => unblock.mutate()}
            >
                Unblock
            </Button>
            {unblock.error !== null && (
                <Alert tone="error">{friendMessage(unblock.error)}</Alert>
            )}
        </Person>
    );
};

/** The people the user blocked, each of whom can be unblocked. */
const BlockedSection = () => {
    const { data: blocked, isPending, refetch } = useBlocked();
    return (
        <Section title="Blocked people">
            {blocked === undefined ? (
                isPending ? (
                    <p>Loading…</p>
                ) : (
                    <>
                        <Alert tone="error">
                            Couldn’t load the people you’ve blocked.
                        </Alert>
                        <div className={styles.actions}>
                            <Button
                                variant="secondary"
                                inline
                                onClick={() => void refetch()}
                            >
                                Try again
                            </Button>
                        </div>
                    </>
                )
            ) : blocked.length === 0 ? (
                <p className={styles.muted}>You haven’t blocked anyone.</p>
            ) : (
                <>
                    <p className={styles.muted}>
                        They can’t send you friend requests. Unblocking doesn’t
                        make you friends again.
                    </p>
                    <ul className={friendStyles.list}>
                        {blocked.map((user) => (
                            <BlockedPerson key={user.id} user={user} />
                        ))}
                    </ul>
                </>
            )}
        </Section>
    );
};

export default BlockedSection;
