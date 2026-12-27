import Button from '../components/Button';
import { useFavoritesOnly } from './favorites';
import styles from './places.module.css';

type Props = {
    /** Whether there's a favorite to show; if not, says how to add one. */
    any: boolean;
};

/** Shows only the favorites, in a list or on the map, and all again. */
const FavoritesFilter = ({ any }: Props) => {
    const { favoritesOnly, toggle } = useFavoritesOnly();
    return (
        <>
            <div className={styles.actions}>
                <Button
                    variant="secondary"
                    inline
                    aria-pressed={favoritesOnly}
                    onClick={toggle}
                >
                    <span aria-hidden="true">{favoritesOnly ? '★' : '☆'}</span>
                    Favorites only
                </Button>
            </div>
            {favoritesOnly && !any && (
                <p>No favorites here yet. Star a place on its page.</p>
            )}
        </>
    );
};

export default FavoritesFilter;
