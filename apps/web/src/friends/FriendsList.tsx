import type { Friend } from '@wwt/shared';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import Button from '../components/Button';
import { sharedWithMePath } from '../sharing/paths';
import { useSharedPlaces } from '../sharing/queries';
import ConfirmChange from './ConfirmChange';
import styles from './friends.module.css';
import Person from './Person';

const FriendItem = ({ user, isWelcome }: Friend) => {
    const { data: places } = useSharedPlaces();
    const count =
        places?.filter(({ owner }) => owner.id === user.id).length ?? 0;
    const [asking, setAsking] = useState<'unfriend' | 'block' | null>(null);
    return (
        <Person user={user}>
            {isWelcome && (
                <p className={styles.note}>
                    Made Where Was That, and shares a few favorite places with
                    everyone who joins.
                </p>
            )}
            {count > 0 && (
                <Link to={sharedWithMePath(user.id)}>
                    {count} {count === 1 ? 'place' : 'places'} shared with you
                </Link>
            )}
            {asking !== null ? (
                <ConfirmChange
                    change={asking}
                    user={user}
                    isWelcome={isWelcome}
                    onCancel={() => setAsking(null)}
                />
            ) : (
                <div className={styles.actions}>
                    <Button
                        variant="secondary"
                        inline
                        aria-label={`Unfriend ${user.displayName}…`}
                        onClick={() => setAsking('unfriend')}
                    >
                        Unfriend…
                    </Button>
                    <Button
                        variant="secondary"
                        inline
                        aria-label={`Block ${user.displayName}…`}
                        onClick={() => setAsking('block')}
                    >
                        Block…
                    </Button>
                </div>
            )}
        </Person>
    );
};

const FriendsList = ({ friends }: { friends: Friend[] }) => {
    const headingId = useId();
    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Your friends</h2>
            {friends.length === 0 ? (
                <p>No friends yet. Send a request to someone you know.</p>
            ) : (
                <ul className={styles.list}>
                    {friends.map((friend) => (
                        <FriendItem key={friend.user.id} {...friend} />
                    ))}
                </ul>
            )}
        </section>
    );
};

export default FriendsList;
