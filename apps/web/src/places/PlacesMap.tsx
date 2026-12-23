import { useId, useMemo } from 'react';
import Map from '../map/Map';
import MapCoverage from './MapCoverage';
import styles from './places.module.css';
import PlacesError from './PlacesError';
import { usePlaces } from './queries';

/** Every place of the user's, on one map. */
const PlacesMap = () => {
    const headingId = useId();
    const { data: places, isPending, refetch } = usePlaces();
    // Kept while the places are the same, so the map isn't moved again.
    const pins = useMemo(
        () =>
            places?.map(({ id, title, lat, lng }) => ({
                id,
                label: title,
                lat,
                lng,
            })),
        [places],
    );

    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Your map</h2>
            {pins !== undefined ? (
                <>
                    <Map label="Map of your places" pins={pins} />
                    <MapCoverage />
                </>
            ) : isPending ? (
                <p>Loading your places…</p>
            ) : (
                <PlacesError onRetry={() => void refetch()} />
            )}
        </section>
    );
};

export default PlacesMap;
