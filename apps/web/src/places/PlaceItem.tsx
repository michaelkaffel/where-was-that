import type { Place } from '@wwt/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import Star from '../components/Star';
import styles from './places.module.css';
import VisitedOn from './VisitedOn';

type Props = {
    place: Pick<Place, 'title' | 'visitedOn' | 'isFavorite'>;
    /** Its page. */
    to: string;
    /** Where its thumbnail is served, or null without a photo. */
    photo: string | null;
    /** Under the title, such as its address. */
    children?: ReactNode;
};

/** One place in a list, the user's own or a friend's. */
const PlaceItem = ({ place, to, photo, children }: Props) => (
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
                <Link to={to} className={styles.itemTitle}>
                    {place.title}
                </Link>
                {place.isFavorite && (
                    <span role="img" aria-label="Favorite">
                        {' '}
                        <Star filled />
                    </span>
                )}
            </span>
            {children}
            <span className={styles.note}>
                <VisitedOn day={place.visitedOn} />
            </span>
        </div>
    </li>
);

export default PlaceItem;
