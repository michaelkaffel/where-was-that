import type { Notification } from '@wwt/shared';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import Avatar from '../avatar/Avatar';
import Alert from '../components/Alert';
import Button from '../components/Button';
import PageLayout from '../components/PageLayout';
import styles from '../notifications/notifications.module.css';
import { sharedPlacePath } from '../sharing/paths';
import { useMarkRead, useNotifications } from '../notifications/queries';

const when = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
});

const Message = ({ notification }: { notification: Notification }) => {
    const { displayName } = notification.actor;
    switch (notification.type) {
        case 'friend_request':
            return (
                <span>
                    {displayName} wants to be friends.{' '}
                    <Link to="/friends">Answer the request</Link>
                </span>
            );
        case 'friend_accepted':
            return (
                <span>
                    You and {displayName} are friends now.{' '}
                    <Link to="/friends">See your friends</Link>
                </span>
            );
        case 'place_shared':
            return (
                <span>
                    {displayName} shared{' '}
                    <Link to={sharedPlacePath(notification.place.id)}>
                        {notification.place.title}
                    </Link>{' '}
                    with you.
                </span>
            );
    }
};

const Item = ({ notification }: { notification: Notification }) => {
    const { actor, createdAt, readAt } = notification;
    return (
        <li className={readAt === null ? styles.unread : styles.item}>
            <Avatar
                id={actor.id}
                name={actor.displayName}
                avatarKey={actor.avatarKey}
            />
            <div className={styles.text}>
                <Message notification={notification} />
                <time dateTime={createdAt} className={styles.note}>
                    {when.format(new Date(createdAt))}
                </time>
            </div>
            {readAt === null && <span className={styles.new}>New</span>}
        </li>
    );
};

const NotificationsList = () => {
    const list = useNotifications();
    const { mutate: markRead } = useMarkRead();
    const items = list.data?.pages.flatMap((page) => page.items);

    // Shown, so read. They keep their “New” until the list next loads.
    const sent = useRef(new Set<string>());
    useEffect(() => {
        const ids = (list.data?.pages ?? [])
            .flatMap((page) => page.items)
            .filter(
                ({ id, readAt }) => readAt === null && !sent.current.has(id),
            )
            .map(({ id }) => id)
            // The most the API takes at once; a page is fewer.
            .slice(0, 50);
        if (ids.length === 0) return;
        for (const id of ids) sent.current.add(id);
        markRead(ids);
    }, [list.data, markRead]);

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
                    <Item key={each.id} notification={each} />
                ))}
            </ul>
            {list.isFetchNextPageError && (
                <Alert tone="error">Couldn’t load more. Try again.</Alert>
            )}
            {list.hasNextPage && (
                <div>
                    <Button
                        variant="secondary"
                        inline
                        busy={list.isFetchingNextPage}
                        busyText="Loading…"
                        onClick={() => void list.fetchNextPage()}
                    >
                        Show older
                    </Button>
                </div>
            )}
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
