import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import Alert from '../components/Alert';
import PageLayout from '../components/PageLayout';
import AddFriend from '../friends/AddFriend';
import InviteFriend from '../friends/InviteFriend';
import { IncomingRequests, SentRequests } from '../friends/FriendRequests';
import FriendsError from '../friends/FriendsError';
import FriendsList from '../friends/FriendsList';
import { useFriendRequests, useFriends } from '../friends/queries';

const FriendsView = ({ isDemo }: { isDemo: boolean }) => {
    const friends = useFriends();
    const requests = useFriendRequests();
    const loaded = friends.data !== undefined && requests.data !== undefined;
    const failed =
        !loaded && (friends.error !== null || requests.error !== null);
    return (
        <PageLayout title="Friends">
            {isDemo ? (
                <Alert tone="info">
                    A demo can’t add real people. Try answering a request, or
                    sharing one of your places with a friend here.
                </Alert>
            ) : (
                <>
                    <AddFriend />
                    <InviteFriend />
                </>
            )}
            {loaded ? (
                <>
                    <IncomingRequests requests={requests.data.incoming} />
                    <FriendsList friends={friends.data} />
                    <SentRequests requests={requests.data.outgoing} />
                </>
            ) : failed ? (
                <FriendsError
                    onRetry={() => {
                        void friends.refetch();
                        void requests.refetch();
                    }}
                />
            ) : (
                <p>Loading your friends…</p>
            )}
        </PageLayout>
    );
};

/** Friends and requests (DESIGN.md, Friends and sharing). */
const Friends = () => {
    const { user } = useSession();
    return user === null ? (
        <SignInGate title="Friends" />
    ) : (
        <FriendsView isDemo={user.isDemo === true} />
    );
};

export default Friends;
