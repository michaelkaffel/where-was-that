import type { PhotoSize, SharedPlace } from '@wwt/shared';
import { useMemo } from 'react';
import { categoryColor } from '../categories/color';
import { useCategories } from '../categories/queries';
import { useCategoryFilter } from '../categories/useCategoryFilter';
import type { Pin } from '../map/MapCanvas';
import { photoUrl, sharedPhotoUrl } from '../photos/url';
import { onlyFavorites, useFavoritesOnly } from '../places/favorites';
import { placePath } from '../places/paths';
import { usePlaces } from '../places/queries';
import { sharedPlacePath } from '../sharing/paths';
import { sharedPins } from '../sharing/pins';
import { useSharedPlaces } from '../sharing/queries';
import { useWhose } from './useWhose';

/** One of the user's places or a friend's, as the map and the list show it. */
export type ShownPlace = {
    id: string;
    title: string;
    /** Its category, and whose it is when it's a friend's. */
    detail: string | undefined;
    visitedOn: string;
    isFavorite: boolean;
    /** Its page. */
    href: string;
    photo: (size: PhotoSize) => string | null;
    pin: Pin;
};

const NONE: SharedPlace[] = [];

/** To tell that a friend's category and one of the user's are the same. */
const sameName = (name: string) => name.trim().toLowerCase();

/**
 * The places the dashboard shows: the user's, the latest added first, then
 * the ones friends share with them, the latest shared first; either alone, only
 * the favorites, or only some categories (DESIGN.md, Dashboard). The map and the list both come from here, so they always agree.
 */
export const usePlacesShown = () => {
    const { data: places, isPending, refetch } = usePlaces();
    const categories = useCategories();
    const shared = useSharedPlaces();
    const { favoritesOnly } = useFavoritesOnly();
    const { whose } = useWhose();
    const { off } = useCategoryFilter();
    const friends = shared.data ?? NONE;
    // With nothing shared there's no choice to make, whatever the address says.
    const showMine = whose !== 'shared' || friends.length === 0;
    const showFriends = whose !== 'mine';

    const shown = useMemo(() => {
        // Wait for the colors and friends' places, so the map doesn't jump,
        // but a map without them beats none.
        if (places === undefined || categories.isPending || shared.isPending) {
            return undefined;
        }
        const byId = new Map(
            categories.data?.map((category) => [category.id, category]),
        );
        const pick = favoritesOnly ? onlyFavorites : <Each>(all: Each[]) => all;
        const mine = pick(showMine ? places : []).filter(
            ({ categoryId }) => !off.has(categoryId),
        );
        // A friend's place goes with the user's category of the same name.
        // One like none of theirs shows only with nothing turned off.
        const namesOn = new Set(
            categories.data
                ?.filter(({ id }) => !off.has(id))
                .map(({ name }) => sameName(name)),
        );
        const own = mine.map((place): ShownPlace => {
            const { id, title, lat, lng } = place;
            const category = byId.get(place.categoryId);
            return {
                id,
                title,
                detail: category?.name,
                visitedOn: place.visitedOn,
                isFavorite: place.isFavorite,
                href: placePath(id),
                photo: (size) => photoUrl(place, size),
                pin: {
                    id,
                    // Named too, so color is never the only clue.
                    label:
                        category === undefined
                            ? title
                            : `${title} (${category.name})`,
                    lat,
                    lng,
                    color: category && categoryColor(category.color),
                },
            };
        });
        // A copy sits right on the friend's pin: show only the user's own.
        const copied = new Set(mine.map((place) => place.copiedFromPlaceId));
        const theirs = pick(showFriends ? friends : []).filter(
            ({ id, categoryName }) =>
                !copied.has(id) &&
                (off.size === 0 || namesOn.has(sameName(categoryName))),
        );
        const pins = new Map(
            sharedPins(theirs, friends).map((pin) => [pin.id, pin]),
        );
        const fromFriends = theirs.flatMap((place): ShownPlace[] => {
            const pin = pins.get(place.id);
            if (pin === undefined) return [];
            return [
                {
                    id: place.id,
                    title: place.title,
                    detail: pin.card?.detail,
                    visitedOn: place.visitedOn,
                    isFavorite: place.isFavorite,
                    href: sharedPlacePath(place.id),
                    photo: (size) => sharedPhotoUrl(place, size),
                    pin,
                },
            ];
        });
        return [...own, ...fromFriends];
    }, [
        places,
        friends,
        showMine,
        showFriends,
        favoritesOnly,
        off,
        categories.data,
        categories.isPending,
        shared.isPending,
    ]);

    return {
        /** Undefined until they've loaded. */
        shown,
        categoriesOff:
            off.size === 0
                ? ('none' as const)
                : off.size === categories.data?.length
                  ? ('all' as const)
                  : ('some' as const),
        failed: places === undefined && !isPending,
        sharedFailed: shared.data === undefined && !shared.isPending,
        /** Whether friends share anything, so there's a choice of whose. */
        hasShared: friends.length > 0,
        /** Whether there's anything a favorites filter could apply to. */
        hasAny:
            (showMine && (places?.length ?? 0) > 0) ||
            (showFriends && friends.length > 0),
        retry: () => void refetch(),
        retryShared: () => void shared.refetch(),
    };
};
