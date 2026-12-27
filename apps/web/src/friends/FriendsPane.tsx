import { Link } from 'react-router';
import Pane from '../components/Pane';
import { IncomingRequest } from './FriendRequests';
import styles from './friends.module.css';
import FriendsError from './FriendsError';
import Person from './Person';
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
                <ul className={styles.list} aria-label="Friend requests">
                    {incoming.map((each) => (
                        <IncomingRequest key={each.user.id} {...each} />
                    ))}
                </ul>
            )}
            {friends.data.length > 0 ? (
                <ul className={styles.list} aria-label="Friends">
                    {friends.data.map(({ user }) => (
                        <Person key={user.id} user={user}>
                            <SharedCount friendId={user.id} />
                        </Person>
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
const FriendsPane = () => (
    <Pane
        title="Friends"
        controls={<Link to="/friends">Add or manage friends</Link>}
    >
        <Lists />
    </Pane>
);

export default FriendsPane;
