import { useCallback, useId, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { categoryColor } from '../categories/color';
import { useCategories } from '../categories/queries';
import Map from '../map/Map';
import MapCoverage from './MapCoverage';
import { onlyFavorites, useFavoritesOnly } from './favorites';
import FavoritesFilter from './FavoritesFilter';
import { placePath } from './paths';
import styles from './places.module.css';
import PlacesError from './PlacesError';
import { usePlaces } from './queries';

/** Every place of the user's, or the favorites, on one map. */
const PlacesMap = () => {
    const headingId = useId();
    const navigate = useNavigate();
    const open = useCallback((href: string) => void navigate(href), [navigate]);
    const { data: places, isPending, refetch } = usePlaces();
    const categories = useCategories();
    const { favoritesOnly } = useFavoritesOnly();
    const pins = useMemo(() => {
        // Wait for the colors, but a map without them beats none.
        if (places === undefined || categories.isPending) return undefined;
        const byId = new globalThis.Map(
            categories.data?.map((category) => [category.id, category]),
        );
        const shown = favoritesOnly ? onlyFavorites(places) : places;
        return shown.map(({ id, title, lat, lng, categoryId }) => {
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
    }, [places, favoritesOnly, categories.data, categories.isPending]);

    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Your map</h2>
            {pins !== undefined ? (
                <>
                    {places !== undefined && places.length > 0 && (
                        <FavoritesFilter
                            any={places.some((place) => place.isFavorite)}
                        />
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
