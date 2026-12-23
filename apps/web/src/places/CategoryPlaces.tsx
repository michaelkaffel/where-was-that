import type { CalendarDate } from '@wwt/shared';
import styles from './places.module.css';
import PlacesError from './PlacesError';
import { usePlaces } from './queries';

/** In UTC, as the date is parsed, so no time zone moves it to another day. */
const dayFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
});
const formatDay = (day: CalendarDate) => dayFormat.format(new Date(day));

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
                    <span className={styles.itemTitle}>{place.title}</span>
                    {place.addressText !== null && (
                        <span>{place.addressText}</span>
                    )}
                    <span className={styles.note}>
                        Visited{' '}
                        <time dateTime={place.visitedOn}>
                            {formatDay(place.visitedOn)}
                        </time>
                    </span>
                </li>
            ))}
        </ul>
    );
};

export default CategoryPlaces;
