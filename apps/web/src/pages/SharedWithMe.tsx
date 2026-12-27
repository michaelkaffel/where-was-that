import type { SharedPlace } from '@wwt/shared';
import { Link } from 'react-router';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import Button from '../components/Button';
import PageLayout from '../components/PageLayout';
import ToggleButton from '../components/ToggleButton';
import { sharedPhotoUrl } from '../photos/url';
import PlaceItem from '../places/PlaceItem';
import styles from '../places/places.module.css';
import { sharedPlacePath } from '../sharing/paths';
import { friendColors } from '../sharing/pins';
import { useSharedPlaces } from '../sharing/queries';
import SharedError from '../sharing/SharedError';
import SharedMap from '../sharing/SharedMap';
import shareStyles from '../sharing/sharing.module.css';
import { useShownFriends } from '../sharing/shown-friends';

/** A switch for each friend, with the color of their pins. */
const FriendToggles = ({
    places,
    owners,
    shown,
    toggle,
    showAll,
}: ReturnType<typeof useShownFriends> & { places: SharedPlace[] }) => {
    const colors = friendColors(places);
    return (
        <div role="group" aria-label="Whose places" className={styles.actions}>
            {owners.map(({ id, displayName }) => (
                <ToggleButton
                    key={id}
                    on={shown.has(id)}
                    onClick={() => toggle(id)}
                >
                    <span
                        aria-hidden="true"
                        className={shareStyles.color}
                        style={{ background: colors.get(id) }}
                    />
                    {displayName}
                </ToggleButton>
            ))}
            {shown.size < owners.length && (
                <Button variant="secondary" inline onClick={showAll}>
                    Show everyone
                </Button>
            )}
        </div>
    );
};

const SharedPlaces = ({ places }: { places: SharedPlace[] }) => {
    const friends = useShownFriends(places);
    const inView = places.filter(({ owner }) => friends.shown.has(owner.id));
    return (
        <>
            {friends.owners.length > 1 && (
                <FriendToggles places={places} {...friends} />
            )}
            {inView.length === 0 && (
                <p>Choose a friend to see what they’ve shared.</p>
            )}
            <SharedMap places={places} friendIds={[...friends.shown].join()} />
            {inView.length > 0 && (
                <ul className={styles.list} aria-label="Places shared with you">
                    {inView.map((place) => (
                        <PlaceItem
                            key={place.id}
                            place={place}
                            to={sharedPlacePath(place.id)}
                            photo={sharedPhotoUrl(place, 'thumbnail')}
                        >
                            <span>
                                {place.categoryName}, from{' '}
                                {place.owner.displayName}
                            </span>
                        </PlaceItem>
                    ))}
                </ul>
            )}
        </>
    );
};

const SharedList = () => {
    const { data: places, isPending, refetch } = useSharedPlaces();
    if (places === undefined) {
        return isPending ? (
            <p>Loading…</p>
        ) : (
            <SharedError onRetry={() => void refetch()} />
        );
    }
    if (places.length === 0) {
        return (
            <p>
                Nothing yet. When a friend shares a place with you, it shows up
                here. <Link to="/friends">See your friends</Link>
            </p>
        );
    }
    return <SharedPlaces places={places} />;
};

/** Places friends have shared (DESIGN.md, Friends and sharing). */
const SharedWithMe = () => {
    const { user } = useSession();
    if (user === null) return <SignInGate title="Shared with me" />;
    return (
        <PageLayout title="Shared with me">
            <SharedList />
        </PageLayout>
    );
};

export default SharedWithMe;
