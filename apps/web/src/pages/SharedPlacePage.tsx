import type { Note, SharedPlace } from '@wwt/shared';
import { useId, useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import Avatar from '../avatar/Avatar';
import PageLayout from '../components/PageLayout';
import friendStyles from '../friends/friends.module.css';
import type { Pin } from '../map/MapCanvas';
import NoteText from '../notes/NoteText';
import { sharedPhotoUrl } from '../photos/url';
import FavoriteButton from '../places/FavoriteButton';
import PlaceLayout from '../places/PlaceLayout';
import styles from '../places/places.module.css';
import { sharedWithMePath } from '../sharing/paths';
import { sharedPins } from '../sharing/pins';
import {
    shareMessage,
    useSetSharedFavorite,
    useSharedPlaces,
} from '../sharing/queries';
import RemoveShared from '../sharing/RemoveShared';
import SaveCopy from '../sharing/SaveCopy';
import SharedError from '../sharing/SharedError';

const Favorite = ({ place }: { place: SharedPlace }) => {
    const favorite = useSetSharedFavorite(place.id);
    return (
        <FavoriteButton
            isFavorite={place.isFavorite}
            busy={favorite.isPending}
            error={
                favorite.error === null ? null : shareMessage(favorite.error)
            }
            onChange={favorite.mutate}
        />
    );
};

const FriendsNotes = ({ name, notes }: { name: string; notes: Note[] }) => {
    const headingId = useId();
    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Notes from {name}</h2>
            {notes.length === 0 ? (
                <p>No notes yet.</p>
            ) : (
                <ul className={styles.list} aria-label="Notes">
                    {notes.map((note) => (
                        <li key={note.id} className={styles.noteItem}>
                            <NoteText note={note} />
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
};

const FriendsPlace = ({
    place,
    all,
}: {
    place: SharedPlace;
    /** Every place shared with the user, which decides the pin's color. */
    all: SharedPlace[];
}) => {
    const { owner } = place;
    const pin = useMemo((): Pin => {
        const [shared] = sharedPins([place], all);
        // Its card would only lead here.
        return {
            id: place.id,
            label: place.title,
            lat: place.lat,
            lng: place.lng,
            color: shared?.color,
            shape: 'friend',
        };
    }, [place, all]);
    return (
        <PlaceLayout
            place={place}
            photo={sharedPhotoUrl(place, 'display')}
            pin={pin}
            owner={
                <div className={friendStyles.person}>
                    <Avatar
                        id={owner.id}
                        name={owner.displayName}
                        avatarKey={owner.avatarKey}
                    />
                    <span>
                        Shared by{' '}
                        <Link to={sharedWithMePath(owner.id)}>
                            {owner.displayName}
                        </Link>
                    </span>
                </div>
            }
            category={place.categoryName}
            actions={
                <>
                    <Favorite place={place} />
                    <SaveCopy place={place} />
                </>
            }
            end={<RemoveShared place={place} />}
        >
            {place.notes !== null && (
                <FriendsNotes name={owner.displayName} notes={place.notes} />
            )}
        </PlaceLayout>
    );
};

const SharedPlaceView = ({ id }: { id: string }) => {
    const { data: places, isPending, refetch } = useSharedPlaces();
    if (places === undefined) {
        return (
            <PageLayout title="Shared place">
                {isPending ? (
                    <p>Loading…</p>
                ) : (
                    <SharedError onRetry={() => void refetch()} />
                )}
            </PageLayout>
        );
    }
    const place = places.find((each) => each.id === id);
    if (place === undefined) {
        return (
            <PageLayout title="Place not available">
                <p>
                    Your friend may have stopped sharing it, or deleted it.{' '}
                    <Link to={sharedWithMePath()}>
                        See what’s shared with you
                    </Link>
                </p>
            </PageLayout>
        );
    }
    return <FriendsPlace place={place} all={places} />;
};

/** A friend's place, to look at (DESIGN.md, Friends and sharing). */
const SharedPlacePage = () => {
    const { user } = useSession();
    const { id = '' } = useParams();
    if (user === null) return <SignInGate title="Shared place" />;
    return <SharedPlaceView key={id} id={id} />;
};

export default SharedPlacePage;
