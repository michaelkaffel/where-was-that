import { NavLink } from 'react-router';
import { useFriendRequests } from './queries';

/** The way to the friends page, with how many requests are waiting. */
const FriendsLink = ({ onClick }: { onClick?: () => void }) => {
    const { data } = useFriendRequests();
    const waiting = data?.incoming.length ?? 0;
    return (
        <NavLink to="/friends" onClick={onClick}>
            Friends
            {waiting > 0 &&
                ` (${waiting} ${waiting === 1 ? 'request' : 'requests'})`}
        </NavLink>
    );
};

export default FriendsLink;
