import Alert from '../components/Alert';
import Button from '../components/Button';
import styles from './places.module.css';

/** Shown when the places couldn't be loaded; the caller's query retries. */
const PlacesError = ({ onRetry }: { onRetry: () => void }) => (
    <div className={styles.section}>
        <Alert tone="error">Couldn’t load your places.</Alert>
        <div className={styles.actions}>
            <Button inline onClick={onRetry}>
                Try again
            </Button>
        </div>
    </div>
);

export default PlacesError;
