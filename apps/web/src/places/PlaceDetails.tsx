import type { Place } from '@wwt/shared';
import { type ReactNode, useMemo } from 'react';
import Map from '../map/Map';
import photoStyles from '../photos/photos.module.css';
import { formatCoordinates, googleMapsUrl } from './coordinates';
import styles from './places.module.css';
import VisitedOn from './VisitedOn';

type Props = {
    place: Pick<
        Place,
        'title' | 'description' | 'lat' | 'lng' | 'visitedOn'
    > & { addressText?: string | null };
    /** Where its photo is served, or null without one. */
    photo: string | null;
    /** The pin's color. */
    color?: string;
    /** Above the date: its category, and whose it is. */
    children: ReactNode;
};

/** What a place's page shows, the user's own or a friend's. */
const PlaceDetails = ({ place, photo, color, children }: Props) => {
    const { title, lat, lng, description, addressText = null } = place;
    const pins = useMemo(
        () => [{ id: 'place', label: title, lat, lng, color }],
        [title, lat, lng, color],
    );
    return (
        <>
            {photo !== null && (
                <img
                    src={photo}
                    alt={`Photo of ${title}`}
                    className={photoStyles.photo}
                />
            )}
            <div className={styles.section}>
                {children}
                <p>
                    <VisitedOn day={place.visitedOn} />
                </p>
                {addressText !== null && (
                    <p className={styles.text}>{addressText}</p>
                )}
                {description !== '' && (
                    <p className={styles.text}>{description}</p>
                )}
            </div>
            <div className={styles.pin}>
                <Map label={`Map of ${title}`} pins={pins} />
                <p className={styles.note}>
                    Coordinates: {formatCoordinates(place)}
                </p>
                <p>
                    <a
                        href={googleMapsUrl(place)}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Open in Google Maps
                    </a>
                </p>
            </div>
        </>
    );
};

export default PlaceDetails;
