import { Link } from 'react-router';
import NotificationItem from './NotificationItem';
import styles from './notifications.module.css';
import { useNotifications } from './queries';
import { useReadWhenShown } from './useReadWhenShown';

/** The rest are on the page. */
const SHOWN = 5;
/** Long enough that passing over the bell doesn't mark anything read. */
const READ_AFTER_MS = 1000;

/** What's in the bell's dropdown. */
const LatestNotifications = () => {
    const { data, isPending } = useNotifications();
    const latest = data?.pages[0]?.items.slice(0, SHOWN);
    useReadWhenShown(latest, READ_AFTER_MS);
    return (
        <>
            {latest === undefined ? (
                <p>
                    {isPending
                        ? 'Loading your notifications…'
                        : 'Couldn’t load your notifications.'}
                </p>
            ) : latest.length === 0 ? (
                <p>Nothing yet.</p>
            ) : (
                <ul className={styles.list} aria-label="Latest">
                    {latest.map((each) => (
                        <NotificationItem key={each.id} notification={each} />
                    ))}
                </ul>
            )}
            <Link to="/notifications">See all notifications</Link>
        </>
    );
};

export default LatestNotifications;
