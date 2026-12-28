import { useMemo, useState } from 'react';
import Map from '../map/Map';
import type { Pin } from '../map/MapCanvas';
import styles from './PlaceStage.module.css';

type Props = {
    title: string;
    /** Where its photo is served, or null without one. */
    photo: string | null;
    pin: Pin;
};

/**
 * What fills a place's page: its photo, with a small map in the corner that
 * trades places with it, or only the map without a photo. Both stay put as
 * they swap, so neither loads again and the map keeps where it was moved to.
 */
const PlaceStage = ({ title, photo, pin }: Props) => {
    const [swapped, setSwapped] = useState(false);
    const [whole, setWhole] = useState(false);
    const pins = useMemo(() => [pin], [pin]);
    const mapLeads = photo === null || swapped;
    return (
        <div className={photo === null ? undefined : styles.withCorner}>
            {photo !== null && (
                <div className={swapped ? styles.corner : styles.lead}>
                    <img
                        key={photo}
                        src={photo}
                        alt={`Photo of ${title}`}
                        className={
                            whole && !swapped ? styles.whole : styles.photo
                        }
                    />
                </div>
            )}
            <div
                className={mapLeads ? styles.lead : styles.corner}
                // A picture of a map while it's small: the button is over it.
                inert={!mapLeads}
            >
                <Map label={`Map of ${title}`} pins={pins} fill />
            </div>
            {photo !== null && !swapped && (
                <button
                    type="button"
                    aria-label="Show the whole photo"
                    aria-pressed={whole}
                    onClick={() => setWhole(!whole)}
                    className={styles.zoom}
                />
            )}
            {photo !== null && (
                <button
                    type="button"
                    aria-label={swapped ? 'Show the photo' : 'Show the map'}
                    onClick={() => setSwapped(!swapped)}
                    className={styles.swap}
                >
                    <span>{swapped ? 'Photo' : 'Map'}</span>
                </button>
            )}
        </div>
    );
};

export default PlaceStage;
