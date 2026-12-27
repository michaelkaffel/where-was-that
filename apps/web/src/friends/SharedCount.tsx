import { Link } from 'react-router';
import { sharedWithMePath } from '../sharing/paths';
import { useSharedPlaces } from '../sharing/queries';

/** How many places a friend shares with the user, leading to them. */
const SharedCount = ({ friendId }: { friendId: string }) => {
    const { data: places } = useSharedPlaces();
    const count =
        places?.filter(({ owner }) => owner.id === friendId).length ?? 0;
    if (count === 0) return null;
    return (
        <Link to={sharedWithMePath(friendId)}>
            {count} {count === 1 ? 'place' : 'places'} shared with you
        </Link>
    );
};

export default SharedCount;
