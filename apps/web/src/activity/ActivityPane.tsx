import type { ActivityEvent, ActivityFilter } from '@wwt/shared';
import { Link } from 'react-router';
import Avatar from '../avatar/Avatar';
import Alert from '../components/Alert';
import Button from '../components/Button';
import Pane from '../components/Pane';
import ShowOlder from '../components/ShowOlder';
import ToggleButton from '../components/ToggleButton';
import listStyles from '../notifications/notifications.module.css';
import { placePath } from '../places/paths';
import { sharedPlacePath } from '../sharing/paths';
import styles from './activity.module.css';
import { useActivity } from './queries';
import { useActivityFilter } from './useActivityFilter';

const FILTERS: [ActivityFilter, string][] = [
    ['all', 'All'],
    ['mine', 'Mine'],
    ['friends', 'Friends'],
];

const NOTHING: Record<ActivityFilter, string> = {
    all: 'Nothing yet. Places you add, and places friends share with you, show up here.',
    mine: 'Nothing yet. Places you add and share show up here.',
    friends: 'Nothing yet. Places friends share with you show up here.',
};

const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

const Message = ({
    event,
    userId,
}: {
    event: ActivityEvent;
    userId: string;
}) => {
    const { actor } = event;
    const isMine = actor.id === userId;
    switch (event.type) {
        case 'friend_accepted':
            return (
                <span>
                    You and {(isMine ? event.friend : actor).displayName} became
                    friends.
                </span>
            );
        case 'place_added':
        case 'place_shared': {
            const { id, title } = event.place;
            // Only the user's own are ever shown as added.
            const did = event.type === 'place_added' ? 'added' : 'shared';
            return isMine ? (
                <span>
                    You {did} <Link to={placePath(id)}>{title}</Link>.
                </span>
            ) : (
                <span>
                    {actor.displayName} shared{' '}
                    <Link to={sharedPlacePath(id)}>{title}</Link> with you.
                </span>
            );
        }
    }
};

const Feed = ({
    filter,
    userId,
}: {
    filter: ActivityFilter;
    userId: string;
}) => {
    const list = useActivity(filter);
    const events = list.data?.pages.flatMap((page) => page.items);
    if (events === undefined) {
        return list.isPending ? (
            <p>Loading activity…</p>
        ) : (
            <>
                <Alert tone="error">Couldn’t load your activity.</Alert>
                <div>
                    <Button inline onClick={() => void list.refetch()}>
                        Try again
                    </Button>
                </div>
            </>
        );
    }
    if (events.length === 0) return <p>{NOTHING[filter]}</p>;
    return (
        <>
            <ul className={listStyles.list} aria-label="Activity">
                {events.map((event) => {
                    // A friendship shows the friend, whoever accepted.
                    const person =
                        event.type === 'friend_accepted' &&
                        event.actor.id === userId
                            ? event.friend
                            : event.actor;
                    return (
                        <li key={event.id} className={listStyles.item}>
                            <Avatar
                                id={person.id}
                                name={person.displayName}
                                avatarKey={person.avatarKey}
                            />
                            <div className={listStyles.text}>
                                <Message event={event} userId={userId} />
                                <time
                                    dateTime={event.createdAt}
                                    className={listStyles.note}
                                >
                                    {day.format(new Date(event.createdAt))}
                                </time>
                            </div>
                        </li>
                    );
                })}
            </ul>
            <ShowOlder list={list} />
        </>
    );
};

/** What the user and their friends have done lately (DESIGN.md, Dashboard). */
const ActivityPane = ({ userId }: { userId: string }) => {
    const { filter, setFilter } = useActivityFilter();
    return (
        <Pane
            title="Activity"
            controls={
                <div
                    role="group"
                    aria-label="Whose activity"
                    className={styles.filters}
                >
                    {FILTERS.map(([each, name]) => (
                        <ToggleButton
                            key={each}
                            on={each === filter}
                            onClick={() => setFilter(each)}
                        >
                            {name}
                        </ToggleButton>
                    ))}
                </div>
            }
        >
            <Feed filter={filter} userId={userId} />
        </Pane>
    );
};

export default ActivityPane;
