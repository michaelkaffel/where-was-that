import type { SharedPlace, UserSummary } from '@wwt/shared';
import type { Pin } from '../map/MapCanvas';
import { sharedPlacePath } from './paths';

/** Everyone who shares a place with the user, by name. */
export const ownersOf = (places: SharedPlace[]): UserSummary[] =>
    [...new Map(places.map(({ owner }) => [owner.id, owner])).values()].sort(
        (a, b) =>
            a.displayName.localeCompare(b.displayName) ||
            a.id.localeCompare(b.id),
    );

/** The avatars' colors, which suit white on top, the most distinct first. */
const COLORS = ['pine', 'rust', 'olive', 'red', 'bark', 'river'] as const;

/**
 * The pin color for each friend, by id. Not their avatar's, which two friends
 * can share: these repeat only after six. Give it every shared place, so a
 * friend has the same color on each map.
 */
export const friendColors = (places: SharedPlace[]): Map<string, string> =>
    new Map(
        ownersOf(places).map(({ id }, index) => [
            id,
            `var(--avatar-${COLORS[index % COLORS.length] ?? 'pine'})`,
        ]),
    );

/** Friends' places as pins; `all` is every place shared with the user. */
export const sharedPins = (shown: SharedPlace[], all: SharedPlace[]): Pin[] => {
    const colors = friendColors(all);
    return shown.map(({ id, title, lat, lng, categoryName, owner }) => {
        const detail = `${categoryName}, shared by ${owner.displayName}`;
        return {
            id,
            label: `${title} (${detail})`,
            lat,
            lng,
            color: colors.get(owner.id),
            shape: 'friend',
            card: { title, detail, href: sharedPlacePath(id) },
        };
    });
};
