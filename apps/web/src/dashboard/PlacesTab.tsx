import { useState } from 'react';
import CategoryToggles from '../categories/CategoryToggles';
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

type Off = ReturnType<typeof usePlacesShown>['categoriesOff'];

// Told what's off, rather than asking for the categories: this appears once
// they've answered, and asking again after a failure would start them over.
const Nothing = ({ categoriesOff }: { categoriesOff: Off }) => {
    const { favoritesOnly } = useFavoritesOnly();
    const { whose } = useWhose();
    const reason = () => {
        if (categoriesOff === 'all') {
            return 'Every category is off. Turn one on to see its places.';
        }
        if (categoriesOff === 'some') {
            return 'Nothing to show in the categories that are on.';
        }
        if (favoritesOnly) {
            return 'No favorites here yet. Star a place on its page.';
        }
        return whose === 'mine'
            ? 'You haven’t added a place yet.'
            : 'Nothing yet. The places you add show up here.';
    };
    return <p>{reason()}</p>;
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
                <Nothing categoriesOff={places.categoriesOff} />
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

/** The categories to show, then the places on the map. */
const PlacesTab = (props: Props) => (
    <>
        <CategoryToggles />
        <List {...props} />
        <MapCoverage />
    </>
);

export default PlacesTab;
