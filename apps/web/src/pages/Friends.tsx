import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import Alert from '../components/Alert';
import Button from '../components/Button';
import PageLayout from '../components/PageLayout';
import AddFriend from '../friends/AddFriend';
import InviteFriend from '../friends/InviteFriend';
import { IncomingRequests, SentRequests } from '../friends/FriendRequests';
import styles from '../friends/friends.module.css';
import FriendsList from '../friends/FriendsList';
import { useFriendRequests, useFriends } from '../friends/queries';

const FriendsView = () => {
    const friends = useFriends();
    const requests = useFriendRequests();
    const loaded = friends.data !== undefined && requests.data !== undefined;
    const failed =
        !loaded && (friends.error !== null || requests.error !== null);
    return (
        <PageLayout title="Friends">
            <AddFriend />
            <InviteFriend />
            {loaded ? (
                <>
                    <IncomingRequests requests={requests.data.incoming} />
                    <FriendsList friends={friends.data} />
                    <SentRequests requests={requests.data.outgoing} />
                </>
            ) : failed ? (
                <div className={styles.section}>
                    <Alert tone="error">Couldn’t load your friends.</Alert>
                    <div className={styles.actions}>
                        <Button
                            inline
                            onClick={() => {
                                void friends.refetch();
                                void requests.refetch();
                            }}
                        >
                            Try again
                        </Button>
                    </div>
                </div>
            ) : (
                <p>Loading your friends…</p>
            )}
        </PageLayout>
    );
};

/** Friends and requests (DESIGN.md, Friends and sharing). */
const Friends = () => {
    const { user } = useSession();
    return user === null ? <SignInGate title="Friends" /> : <FriendsView />;
};

export default Friends;
