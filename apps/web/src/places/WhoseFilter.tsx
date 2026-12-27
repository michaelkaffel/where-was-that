import ToggleButton from '../components/ToggleButton';
import styles from './places.module.css';
import { useWhose, WHOSE, type Whose } from './whose';

const NAMES: Record<Whose, string> = {
    all: 'All',
    mine: 'Mine',
    shared: 'Shared with me',
};

/** The user's own places on the map, friends', or both. */
const WhoseFilter = () => {
    const { whose, setWhose } = useWhose();
    return (
        <div role="group" aria-label="Whose places" className={styles.actions}>
            {WHOSE.map((each) => (
                <ToggleButton
                    key={each}
                    on={each === whose}
                    onClick={() => setWhose(each)}
                >
                    {NAMES[each]}
                </ToggleButton>
            ))}
        </div>
    );
};

export default WhoseFilter;
