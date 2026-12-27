import { Link } from 'react-router';
import { useFriendRequests } from './queries';

/** The way to the friends page, with how many requests are waiting. */
const FriendsLink = () => {
    const { data } = useFriendRequests();
    const waiting = data?.incoming.length ?? 0;
    return (
        <Link to="/friends">
            Friends
            {waiting > 0 &&
                ` (${waiting} ${waiting === 1 ? 'request' : 'requests'})`}
        </Link>
    );
};

export default FriendsLink;
