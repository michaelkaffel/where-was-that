import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import VisitedOn from '../places/VisitedOn';
import styles from './PlacesTab.module.css';
import type { ShownPlace } from './usePlacesShown';

type Props = {
    place: ShownPlace;
    selected: boolean;
    /** Beside the map, a row shows its place there; if not, it opens it. */
    onSelect: ((id: string, row: HTMLElement) => void) | null;
};

const PlaceRow = ({ place, selected, onSelect }: Props) => {
    const { search } = useLocation();
    const row = useRef<HTMLLIElement>(null);
    const photo = place.photo('thumbnail');
    const showing = selected && onSelect !== null;

    // Picked on the map, or on the way back from its page.
    useEffect(() => {
        if (showing) row.current?.scrollIntoView({ block: 'nearest' });
    }, [showing]);

    const onMap = new URLSearchParams(search);
    onMap.set('place', place.id);
    return (
        <li ref={row} className={showing ? styles.selected : styles.row}>
            {photo !== null ? (
                // Its title is right beside it.
                <img
                    src={photo}
                    alt=""
                    loading="lazy"
                    className={styles.thumbnail}
                />
            ) : (
                <span aria-hidden="true" className={styles.noPhoto}>
                    <span style={{ background: place.pin.color }} />
                </span>
            )}
            <div className={styles.text}>
                <span>
                    <Link
                        to={
                            onSelect === null
                                ? place.href
                                : { search: `?${onMap.toString()}` }
                        }
                        aria-current={showing || undefined}
                        onClick={(event) => {
                            // A new tab or window is the browser's to open.
                            if (
                                onSelect === null ||
                                event.metaKey ||
                                event.ctrlKey ||
                                event.shiftKey
                            ) {
                                return;
                            }
                            event.preventDefault();
                            onSelect(place.id, event.currentTarget);
                        }}
                        className={styles.title}
                    >
                        {place.title}
                    </Link>
                    {place.isFavorite && (
                        <span
                            role="img"
                            aria-label="Favorite"
                            className={styles.star}
                        >
                            {' '}
                            ★
                        </span>
                    )}
                </span>
                <span className={styles.note}>{place.detail}</span>
                <span className={styles.note}>
                    <VisitedOn day={place.visitedOn} />
                </span>
            </div>
        </li>
    );
};

export default PlaceRow;
