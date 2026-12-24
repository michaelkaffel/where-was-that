import { Link } from 'react-router';
import { placePath } from './paths';
import styles from './places.module.css';
import VisitedOn from './VisitedOn';
import PlacesError from './PlacesError';
import { usePlaces } from './queries';

/** The user's places in one category, the latest added first. */
const CategoryPlaces = ({ categoryId }: { categoryId: string }) => {
    const { data, isPending, refetch } = usePlaces();
    if (data === undefined) {
        return isPending ? (
            <p>Loading your places…</p>
        ) : (
            <PlacesError onRetry={() => void refetch()} />
        );
    }
    const places = data.filter((place) => place.categoryId === categoryId);
    if (places.length === 0) return <p>No places here yet.</p>;
    return (
        <ul className={styles.list} aria-label="Places">
            {places.map((place) => (
                <li key={place.id} className={styles.item}>
                    <span>
                        <Link
                            to={placePath(place.id)}
                            className={styles.itemTitle}
                        >
                            {place.title}
                        </Link>
                        {place.isFavorite && (
                            <span role="img" aria-label="Favorite">
                                {' '}
                                ★
                            </span>
                        )}
                    </span>
                    {place.addressText !== null && (
                        <span>{place.addressText}</span>
                    )}
                    <span className={styles.note}>
                        <VisitedOn day={place.visitedOn} />
                    </span>
                </li>
            ))}
        </ul>
    );
};

export default CategoryPlaces;
