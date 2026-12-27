import {
    type FriendRequest,
    FRIEND_REQUEST_DAYS,
    type SentRequest,
} from '@wwt/shared';
import { useId, useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import ConfirmChange from './ConfirmChange';
import styles from './friends.module.css';
import Person from './Person';
import { friendMessage, useFriendChange } from './queries';

/** One request to answer, in a list. */
export const IncomingRequest = ({ user }: FriendRequest) => {
    const accept = useFriendChange('accept', user.id);
    const decline = useFriendChange('decline', user.id);
    const [blocking, setBlocking] = useState(false);
    const error = accept.error ?? decline.error;
    const busy = accept.isPending || decline.isPending;
    return (
        <Person user={user}>
            {blocking ? (
                <ConfirmChange
                    change="block"
                    user={user}
                    onCancel={() => setBlocking(false)}
                />
            ) : (
                <div className={styles.actions}>
                    <Button
                        inline
                        disabled={busy}
                        aria-label={`Accept ${user.displayName}`}
                        onClick={() => accept.mutate()}
                    >
                        Accept
                    </Button>
                    <Button
                        variant="secondary"
                        inline
                        disabled={busy}
                        aria-label={`Decline ${user.displayName}`}
                        onClick={() => decline.mutate()}
                    >
                        Decline
                    </Button>
                    <Button
                        variant="secondary"
                        inline
                        disabled={busy}
                        aria-label={`Block ${user.displayName}…`}
                        onClick={() => setBlocking(true)}
                    >
                        Block…
                    </Button>
                </div>
            )}
            {error !== null && (
                <Alert tone="error">{friendMessage(error)}</Alert>
            )}
        </Person>
    );
};

const OutgoingRequest = ({ id, to }: SentRequest) => {
    const cancel = useFriendChange('cancel', id);
    return (
        <li className={styles.item}>
            <span className={styles.name}>{to}</span>
            <div className={styles.actions}>
                <Button
                    variant="secondary"
                    inline
                    busy={cancel.isPending}
                    busyText="Cancelling…"
                    aria-label={`Cancel request to ${to}`}
                    onClick={() => cancel.mutate()}
                >
                    Cancel
                </Button>
            </div>
            {cancel.error !== null && (
                <Alert tone="error">{friendMessage(cancel.error)}</Alert>
            )}
        </li>
    );
};

/** Requests to answer; nothing without any. */
export const IncomingRequests = ({
    requests,
}: {
    requests: FriendRequest[];
}) => {
    const headingId = useId();
    if (requests.length === 0) return null;
    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Friend requests</h2>
            <ul className={styles.list}>
                {requests.map((each) => (
                    <IncomingRequest key={each.user.id} {...each} />
                ))}
            </ul>
        </section>
    );
};

/** What the user typed for each request, never who it matched. */
export const SentRequests = ({ requests }: { requests: SentRequest[] }) => {
    const headingId = useId();
    if (requests.length === 0) return null;
    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Sent requests</h2>
            <p className={styles.note}>
                Waiting for an answer. A request lasts {FRIEND_REQUEST_DAYS}{' '}
                days.
            </p>
            <ul className={styles.list}>
                {requests.map((each) => (
                    <OutgoingRequest key={each.id} {...each} />
                ))}
            </ul>
        </section>
    );
};
