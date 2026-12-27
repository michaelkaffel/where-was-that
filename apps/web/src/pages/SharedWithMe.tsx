import type { UserSummary } from '@wwt/shared';
import { Link, useSearchParams } from 'react-router';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import PageLayout from '../components/PageLayout';
import SelectField from '../components/SelectField';
import { sharedPhotoUrl } from '../photos/url';
import PlaceItem from '../places/PlaceItem';
import styles from '../places/places.module.css';
import { sharedPlacePath } from '../sharing/paths';
import { useSharedPlaces } from '../sharing/queries';
import SharedError from '../sharing/SharedError';

const EVERYONE = '';

const SharedList = () => {
    const { data: places, isPending, refetch } = useSharedPlaces();
    // In the address, so a friend's places have a link of their own.
    const [params, setParams] = useSearchParams();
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
    const owners = [
        ...new Map<string, UserSummary>(
            places.map(({ owner }) => [owner.id, owner]),
        ).values(),
    ].sort((a, b) => a.displayName.localeCompare(b.displayName));
    // One who has stopped sharing is no choice, so everyone's show.
    const friend = owners.find(({ id }) => id === params.get('friend'));
    const shown = places.filter(
        ({ owner }) => friend === undefined || owner.id === friend.id,
    );
    return (
        <>
            {owners.length > 1 && (
                <SelectField
                    label="Shared by"
                    value={friend?.id ?? EVERYONE}
                    onChange={(event) => {
                        const { value } = event.target;
                        setParams(value === EVERYONE ? {} : { friend: value });
                    }}
                >
                    <option value={EVERYONE}>All friends</option>
                    {owners.map(({ id, displayName, username }) => (
                        <option key={id} value={id}>
                            {displayName} (@{username})
                        </option>
                    ))}
                </SelectField>
            )}
            <ul className={styles.list} aria-label="Places shared with you">
                {shown.map((place) => (
                    <PlaceItem
                        key={place.id}
                        place={place}
                        to={sharedPlacePath(place.id)}
                        photo={sharedPhotoUrl(place, 'thumbnail')}
                    >
                        <span>
                            {place.categoryName}, from {place.owner.displayName}
                        </span>
                    </PlaceItem>
                ))}
            </ul>
        </>
    );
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
