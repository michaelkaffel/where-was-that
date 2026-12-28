import { useState } from 'react';
import CategoryLinks from '../categories/CategoryLinks';
import Button from '../components/Button';
import { useWide } from '../layout/useWide';
import { useFavoritesOnly } from '../places/favorites';
import MapCoverage from '../places/MapCoverage';
import PlacesError from '../places/PlacesError';
import SharedError from '../sharing/SharedError';
import PlaceRow from './PlaceRow';
import styles from './PlacesTab.module.css';
import type { usePlacesShown } from './usePlacesShown';
import { useWhose } from './useWhose';

/** How many at first, and with each "Show more". */
const PAGE = 20;

type Props = {
    places: ReturnType<typeof usePlacesShown>;
    selectedId: string | null;
    onSelect: (id: string, row: HTMLElement) => void;
};

const Nothing = () => {
    const { favoritesOnly } = useFavoritesOnly();
    const { whose } = useWhose();
    return (
        <p>
            {favoritesOnly
                ? 'No favorites here yet. Star a place on its page.'
                : whose === 'mine'
                  ? 'You haven’t added a place yet.'
                  : 'Nothing yet. The places you add show up here.'}
        </p>
    );
};

const List = ({ places, selectedId, onSelect }: Props) => {
    const wide = useWide();
    const [count, setCount] = useState(PAGE);
    if (places.shown === undefined) {
        return places.failed ? (
            <PlacesError onRetry={places.retry} />
        ) : (
            <p>Loading your places…</p>
        );
    }
    const { shown } = places;
    // Down to the selected one, wherever it is.
    const least = shown.findIndex(({ id }) => id === selectedId) + 1;
    const listed = shown.slice(0, Math.max(count, wide ? least : 0));
    return (
        <>
            {places.sharedFailed && (
                <SharedError onRetry={places.retryShared} />
            )}
            {shown.length === 0 ? (
                <Nothing />
            ) : (
                <ul aria-label="Places" className={styles.list}>
                    {listed.map((place) => (
                        <PlaceRow
                            key={place.id}
                            place={place}
                            selected={place.id === selectedId}
                            onSelect={wide ? onSelect : null}
                        />
                    ))}
                </ul>
            )}
            {listed.length < shown.length && (
                <div>
                    <Button
                        variant="secondary"
                        inline
                        onClick={() => setCount(listed.length + PAGE)}
                    >
                        Show more
                    </Button>
                </div>
            )}
        </>
    );
};

/** The categories, then the places on the map. */
const PlacesTab = (props: Props) => (
    <>
        <CategoryLinks />
        <List {...props} />
        <MapCoverage />
    </>
);

export default PlacesTab;
