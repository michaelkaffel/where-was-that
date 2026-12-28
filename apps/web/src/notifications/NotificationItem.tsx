import type { Notification } from '@wwt/shared';
import { Link } from 'react-router';
import Avatar from '../avatar/Avatar';
import { sharedPlacePath } from '../sharing/paths';
import styles from './notifications.module.css';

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

/** One notification, on the page or in the bell's dropdown. */
const NotificationItem = ({ notification }: { notification: Notification }) => {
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

export default NotificationItem;
