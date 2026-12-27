import { photoUrl } from '../photos/url';
import { onlyFavorites, useFavoritesOnly } from './favorites';
import FavoritesFilter from './FavoritesFilter';
import { placePath } from './paths';
import PlaceItem from './PlaceItem';
import styles from './places.module.css';
import PlacesError from './PlacesError';
import { usePlaces } from './queries';

/** The user's places in one category, or its favorites, the latest first. */
const CategoryPlaces = ({ categoryId }: { categoryId: string }) => {
    const { data, isPending, refetch } = usePlaces();
    const { favoritesOnly } = useFavoritesOnly();
    if (data === undefined) {
        return isPending ? (
            <p>Loading your places…</p>
        ) : (
            <PlacesError onRetry={() => void refetch()} />
        );
    }
    const places = data.filter((place) => place.categoryId === categoryId);
    if (places.length === 0) return <p>No places here yet.</p>;
    const favorites = onlyFavorites(places);
    const shown = favoritesOnly ? favorites : places;
    return (
        <>
            <FavoritesFilter any={favorites.length > 0} />
            {shown.length > 0 && (
                <ul className={styles.list} aria-label="Places">
                    {shown.map((place) => (
                        <PlaceItem
                            key={place.id}
                            place={place}
                            to={placePath(place.id)}
                            photo={photoUrl(place, 'thumbnail')}
                        >
                            {place.addressText !== null && (
                                <span>{place.addressText}</span>
                            )}
                        </PlaceItem>
                    ))}
                </ul>
            )}
        </>
    );
};

export default CategoryPlaces;
