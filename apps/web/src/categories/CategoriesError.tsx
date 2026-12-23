import Alert from '../components/Alert';
import Button from '../components/Button';
import styles from './categories.module.css';

/**
 * Shown when the categories couldn't be loaded. The retry comes from the
 * caller's query: a query of its own would load again on mounting, and a
 * lasting fault would swap this and the loading message forever.
 */
const CategoriesError = ({ onRetry }: { onRetry: () => void }) => (
    <div className={styles.form}>
        <Alert tone="error">Couldn’t load your categories.</Alert>
        <div className={styles.actions}>
            <Button inline onClick={onRetry}>
                Try again
            </Button>
        </div>
    </div>
);

export default CategoriesError;
