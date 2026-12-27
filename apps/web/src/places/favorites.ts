import { useSearchParams } from 'react-router';

/**
 * Whether only favorites are shown, kept in the address as `?favorites=1`
 * (DESIGN.md, Frontend state), so it lasts through a reload and Back undoes it.
 */
export const useFavoritesOnly = () => {
    const [params, setParams] = useSearchParams();
    const favoritesOnly = params.get('favorites') === '1';
    const toggle = () =>
        setParams((current) => {
            const next = new URLSearchParams(current);
            if (favoritesOnly) next.delete('favorites');
            else next.set('favorites', '1');
            return next;
        });
    return { favoritesOnly, toggle };
};

export const onlyFavorites = <Each extends { isFavorite: boolean }>(
    places: Each[],
): Each[] => places.filter((place) => place.isFavorite);
