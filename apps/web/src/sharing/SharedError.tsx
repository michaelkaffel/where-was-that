import Alert from '../components/Alert';
import Button from '../components/Button';
import styles from '../places/places.module.css';

/** Shown when friends' places couldn't be loaded. */
const SharedError = ({ onRetry }: { onRetry: () => void }) => (
    <div className={styles.section}>
        <Alert tone="error">Couldn’t load the places shared with you.</Alert>
        <div className={styles.actions}>
            <Button inline onClick={onRetry}>
                Try again
            </Button>
        </div>
    </div>
);

export default SharedError;
