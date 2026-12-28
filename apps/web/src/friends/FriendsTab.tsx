import { Link } from 'react-router';
import Avatar from '../avatar/Avatar';
import { IncomingRequest } from './FriendRequests';
import styles from './friends.module.css';
import FriendsError from './FriendsError';
import { useFriendRequests, useFriends } from './queries';
import SharedCount from './SharedCount';

const Lists = () => {
    const friends = useFriends();
    const requests = useFriendRequests();
    if (friends.data === undefined || requests.data === undefined) {
        return friends.error === null && requests.error === null ? (
            <p>Loading your friends…</p>
        ) : (
            <FriendsError
                onRetry={() => {
                    void friends.refetch();
                    void requests.refetch();
                }}
            />
        );
    }
    const { incoming, outgoing } = requests.data;
    return (
        <>
            {incoming.length > 0 && (
                <ul className={styles.asking} aria-label="Friend requests">
                    {incoming.map((each) => (
                        <IncomingRequest key={each.user.id} {...each} />
                    ))}
                </ul>
            )}
            {friends.data.length > 0 ? (
                <ul className={styles.list} aria-label="Friends">
                    {friends.data.map(({ user }) => (
                        <li key={user.id} className={styles.person}>
                            <Avatar
                                id={user.id}
                                name={user.displayName}
                                avatarKey={user.avatarKey}
                            />
                            <div className={styles.names}>
                                <span className={styles.name}>
                                    {user.displayName}
                                </span>
                                <span className={styles.note}>
                                    @{user.username}
                                </span>
                                <span className={styles.note}>
                                    <SharedCount friendId={user.id} />
                                </span>
                            </div>
                        </li>
                    ))}
                </ul>
            ) : (
                <p>No friends yet. Send a request to someone you know.</p>
            )}
            {outgoing.length > 0 && (
                <p className={styles.note}>
                    {outgoing.length === 1
                        ? 'A request you sent is'
                        : `${outgoing.length} requests you sent are`}{' '}
                    waiting for an answer.
                </p>
            )}
        </>
    );
};

/** The dashboard's friends, with any requests to answer first. */
const FriendsTab = () => (
    <>
        <Lists />
        <p>
            <Link to="/friends">Add or manage friends</Link>
        </p>
    </>
);

export default FriendsTab;
