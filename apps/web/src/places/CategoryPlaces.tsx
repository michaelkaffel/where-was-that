import type { Place } from '@wwt/shared';
import { Link } from 'react-router';
import { photoUrl } from '../photos/url';
import { onlyFavorites, useFavoritesOnly } from './favorites';
import FavoritesFilter from './FavoritesFilter';
import { placePath } from './paths';
import styles from './places.module.css';
import VisitedOn from './VisitedOn';
import PlacesError from './PlacesError';
import { usePlaces } from './queries';

const PlaceItem = ({ place }: { place: Place }) => {
    const photo = photoUrl(place, 'thumbnail');
    return (
        <li className={styles.item}>
            {photo !== null && (
                // Its title is right beside it.
                <img
                    src={photo}
                    alt=""
                    loading="lazy"
                    className={styles.thumbnail}
                />
            )}
            <div className={styles.itemText}>
                <span>
                    <Link to={placePath(place.id)} className={styles.itemTitle}>
                        {place.title}
                    </Link>
                    {place.isFavorite && (
                        <span role="img" aria-label="Favorite">
                            {' '}
                            ★
                        </span>
                    )}
                </span>
                {place.addressText !== null && <span>{place.addressText}</span>}
                <span className={styles.note}>
                    <VisitedOn day={place.visitedOn} />
                </span>
            </div>
        </li>
    );
};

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
                        <PlaceItem key={place.id} place={place} />
                    ))}
                </ul>
            )}
        </>
    );
};

export default CategoryPlaces;
