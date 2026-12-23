import { useId, useMemo } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import { CONTACT_EMAIL } from '../contact';
import Map from '../map/Map';
import styles from './places.module.css';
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
                    <p className={styles.note}>
                        The map covers North and Central America. Want another
                        continent? Email{' '}
                        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                    </p>
                </>
            ) : isPending ? (
                <p>Loading your places…</p>
            ) : (
                <>
                    <Alert tone="error">Couldn’t load your places.</Alert>
                    <div>
                        <Button inline onClick={() => void refetch()}>
                            Try again
                        </Button>
                    </div>
                </>
            )}
        </section>
    );
};

export default PlacesMap;
