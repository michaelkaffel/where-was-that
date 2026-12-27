import type { SharedPlace } from '@wwt/shared';
import { useCallback, useId, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { categoryColor } from '../categories/color';
import { useCategories } from '../categories/queries';
import Map from '../map/Map';
import type { Pin } from '../map/MapCanvas';
import { sharedPins } from '../sharing/pins';
import { useSharedPlaces } from '../sharing/queries';
import SharedError from '../sharing/SharedError';
import MapCoverage from './MapCoverage';
import { onlyFavorites, useFavoritesOnly } from './favorites';
import FavoritesFilter from './FavoritesFilter';
import { placePath } from './paths';
import styles from './places.module.css';
import PlacesError from './PlacesError';
import { usePlaces } from './queries';
import { useWhose } from './whose';
import WhoseFilter from './WhoseFilter';

const NONE: SharedPlace[] = [];

/**
 * The user's places and the ones friends share with them, on one map: all,
 * either, or only the favorites (DESIGN.md, Friends and sharing).
 */
const PlacesMap = () => {
    const headingId = useId();
    const navigate = useNavigate();
    const open = useCallback((href: string) => void navigate(href), [navigate]);
    const { data: places, isPending, refetch } = usePlaces();
    const categories = useCategories();
    const shared = useSharedPlaces();
    const { favoritesOnly } = useFavoritesOnly();
    const { whose } = useWhose();
    const friends = shared.data ?? NONE;
    // With nothing shared there's no choice to make, whatever the address says.
    const showMine = whose !== 'shared' || friends.length === 0;
    const showFriends = whose !== 'mine';
    const pins = useMemo(() => {
        // Wait for the colors and friends' places, so the map doesn't jump,
        // but a map without them beats none.
        if (places === undefined || categories.isPending || shared.isPending) {
            return undefined;
        }
        const byId = new globalThis.Map(
            categories.data?.map((category) => [category.id, category]),
        );
        const pick = favoritesOnly
            ? onlyFavorites
            : <Each,>(all: Each[]) => all;
        const mine = pick(showMine ? places : []);
        const own = mine.map(({ id, title, lat, lng, categoryId }): Pin => {
            const category = byId.get(categoryId);
            return {
                id,
                // Named too, so color is never the only clue.
                label:
                    category === undefined
                        ? title
                        : `${title} (${category.name})`,
                lat,
                lng,
                card: {
                    title,
                    detail: category?.name,
                    href: placePath(id),
                },
                color: category && categoryColor(category.color),
            };
        });
        // A copy sits right on the friend's pin: show only the user's own.
        const copied = new Set(mine.map((place) => place.copiedFromPlaceId));
        const theirs = pick(showFriends ? friends : []).filter(
            ({ id }) => !copied.has(id),
        );
        return [...own, ...sharedPins(theirs, friends)];
    }, [
        places,
        friends,
        showMine,
        showFriends,
        favoritesOnly,
        categories.data,
        categories.isPending,
        shared.isPending,
    ]);
    const inView = [
        ...(showMine ? (places ?? []) : []),
        ...(showFriends ? friends : []),
    ];

    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Your map</h2>
            {pins !== undefined ? (
                <>
                    {friends.length > 0 && <WhoseFilter />}
                    {shared.data === undefined && (
                        <SharedError onRetry={() => void shared.refetch()} />
                    )}
                    {inView.length > 0 ? (
                        <FavoritesFilter
                            any={inView.some((place) => place.isFavorite)}
                        />
                    ) : (
                        whose === 'mine' &&
                        friends.length > 0 && (
                            <p>You haven’t added a place yet.</p>
                        )
                    )}
                    <Map label="Map of your places" pins={pins} onOpen={open} />
                    <MapCoverage />
                </>
            ) : isPending || places !== undefined ? (
                <p>Loading your places…</p>
            ) : (
                <PlacesError onRetry={() => void refetch()} />
            )}
        </section>
    );
};

export default PlacesMap;
