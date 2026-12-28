import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import Alert from '../components/Alert';
import Button from '../components/Button';
import PageLayout from '../components/PageLayout';
import ShowOlder from '../components/ShowOlder';
import NotificationItem from '../notifications/NotificationItem';
import styles from '../notifications/notifications.module.css';
import { useNotifications } from '../notifications/queries';
import { useReadWhenShown } from '../notifications/useReadWhenShown';

const NotificationsList = () => {
    const list = useNotifications();
    const items = list.data?.pages.flatMap((page) => page.items);

    useReadWhenShown(items);

    if (items === undefined) {
        return list.isPending ? (
            <p>Loading your notifications…</p>
        ) : (
            <>
                <Alert tone="error">Couldn’t load your notifications.</Alert>
                <div>
                    <Button inline onClick={() => void list.refetch()}>
                        Try again
                    </Button>
                </div>
            </>
        );
    }
    if (items.length === 0) {
        return (
            <p>
                Nothing yet. You’ll hear about friend requests, new friends and
                places shared with you here.
            </p>
        );
    }
    return (
        <>
            <ul className={styles.list} aria-label="Notifications">
                {items.map((each) => (
                    <NotificationItem key={each.id} notification={each} />
                ))}
            </ul>
            <ShowOlder list={list} />
        </>
    );
};

/** What happened since the user last looked (DESIGN.md, Friends and sharing). */
const Notifications = () => {
    const { user } = useSession();
    if (user === null) return <SignInGate title="Notifications" />;
    return (
        <PageLayout title="Notifications">
            <NotificationsList />
        </PageLayout>
    );
};

export default Notifications;
