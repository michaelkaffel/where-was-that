import type { PlaceShare } from '@wwt/shared';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import Alert from '../components/Alert';
import Button from '../components/Button';
import { useFriends } from '../friends/queries';
import styles from '../places/places.module.css';
import { useShares } from './queries';
import ShareForm from './ShareForm';

const names = new Intl.ListFormat('en-US');

const summaryOf = (shares: PlaceShare[]): string =>
    shares.length === 0
        ? 'Only you can see this place.'
        : `Shared with ${names.format(
              shares.map(({ user, includeNotes }) =>
                  includeNotes
                      ? `${user.displayName} (with notes)`
                      : user.displayName,
              ),
          )}.`;

/** Who the user's place is shared with, and a form to change it. */
const ShareSection = ({ placeId }: { placeId: string }) => {
    const headingId = useId();
    const shares = useShares(placeId);
    const friends = useFriends();
    // Nobody would see what's shared with the welcome friend.
    const canPick = friends.data?.filter(({ isWelcome }) => !isWelcome) ?? [];
    const [open, setOpen] = useState(false);

    const content = () => {
        if (shares.data === undefined || friends.data === undefined) {
            return shares.isError || friends.isError ? (
                <>
                    <Alert tone="error">
                        Couldn’t load who this is shared with.
                    </Alert>
                    <div className={styles.actions}>
                        <Button
                            inline
                            onClick={() => {
                                void shares.refetch();
                                void friends.refetch();
                            }}
                        >
                            Try again
                        </Button>
                    </div>
                </>
            ) : (
                <p>Loading…</p>
            );
        }
        if (canPick.length === 0) {
            return (
                <p>
                    Only you can see this place.{' '}
                    <Link to="/friends">Add a friend</Link> to share it with
                    them.
                </p>
            );
        }
        if (open) {
            return (
                <ShareForm
                    placeId={placeId}
                    friends={canPick}
                    shares={shares.data}
                    onClose={() => setOpen(false)}
                />
            );
        }
        return (
            <>
                <p className={styles.text}>{summaryOf(shares.data)}</p>
                <div className={styles.actions}>
                    <Button
                        variant="secondary"
                        inline
                        onClick={() => setOpen(true)}
                    >
                        {shares.data.length === 0
                            ? 'Share…'
                            : 'Change sharing…'}
                    </Button>
                </div>
            </>
        );
    };

    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Sharing</h2>
            {content()}
        </section>
    );
};

export default ShareSection;
