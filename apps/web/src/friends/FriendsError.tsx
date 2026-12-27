import Alert from '../components/Alert';
import Button from '../components/Button';
import styles from './friends.module.css';

/** Shown when the friends couldn't be loaded; the caller's queries retry. */
const FriendsError = ({ onRetry }: { onRetry: () => void }) => (
    <div className={styles.section}>
        <Alert tone="error">Couldn’t load your friends.</Alert>
        <div className={styles.actions}>
            <Button inline onClick={onRetry}>
                Try again
            </Button>
        </div>
    </div>
);

export default FriendsError;
