import { useFavoritesOnly } from '../places/favorites';
import styles from './MapFilters.module.css';
import { useWhose, WHOSE, type Whose } from './useWhose';

const NAMES: Record<Whose, string> = {
    all: 'All',
    mine: 'Mine',
    shared: 'Shared',
};

type Props = {
    /** Offers the user's own or friends' places, when there are both. */
    whose: boolean;
    favorites: boolean;
};

/** What the map and the list show, floating over the map. */
const MapFilters = ({ whose: offersWhose, favorites }: Props) => {
    const { whose, setWhose } = useWhose();
    const { favoritesOnly, toggle } = useFavoritesOnly();
    if (!offersWhose && !favorites) return null;
    return (
        <div className={styles.filters}>
            {offersWhose && (
                <div
                    role="group"
                    aria-label="Whose places"
                    className={styles.box}
                >
                    {WHOSE.map((each) => (
                        <button
                            key={each}
                            type="button"
                            aria-pressed={each === whose}
                            onClick={() => setWhose(each)}
                            className={styles.choice}
                        >
                            {NAMES[each]}
                        </button>
                    ))}
                </div>
            )}
            {favorites && (
                <div className={styles.box}>
                    <button
                        type="button"
                        aria-label="Favorites only"
                        aria-pressed={favoritesOnly}
                        onClick={toggle}
                        className={styles.choice}
                    >
                        <span aria-hidden="true">
                            {favoritesOnly ? '★' : '☆'}
                        </span>{' '}
                        Favorites
                    </button>
                </div>
            )}
        </div>
    );
};

export default MapFilters;
