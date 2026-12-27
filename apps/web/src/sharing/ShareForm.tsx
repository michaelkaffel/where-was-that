import type { Friend, PlaceShare, SetPlaceShares } from '@wwt/shared';
import { type SyntheticEvent, useState } from 'react';
import Avatar from '../avatar/Avatar';
import Alert from '../components/Alert';
import Button from '../components/Button';
import styles from '../places/places.module.css';
import { shareMessage, useSetShares } from './queries';
import shareStyles from './sharing.module.css';

type Props = {
    placeId: string;
    friends: Friend[];
    shares: PlaceShare[];
    onClose: () => void;
};

/** Friends to tick, each with or without the notes. */
const ShareForm = ({ placeId, friends, shares, onClose }: Props) => {
    const save = useSetShares(placeId);
    // Who is ticked, and whether they get the notes.
    const [chosen, setChosen] = useState<ReadonlyMap<string, boolean>>(
        () =>
            new Map(
                shares.map(({ user, includeNotes }) => [user.id, includeNotes]),
            ),
    );

    const choose = (id: string, includeNotes: boolean | null) =>
        setChosen((current) => {
            const next = new Map(current);
            if (includeNotes === null) next.delete(id);
            else next.set(id, includeNotes);
            return next;
        });

    const submit = (event: SyntheticEvent) => {
        event.preventDefault();
        // Only friends still listed: one who left meanwhile has no tick to
        // take away.
        const body: SetPlaceShares['shares'] = friends.flatMap(({ user }) => {
            const includeNotes = chosen.get(user.id);
            return includeNotes === undefined
                ? []
                : [{ userId: user.id, includeNotes }];
        });
        save.mutate(body, { onSuccess: onClose });
    };

    return (
        <form className={styles.form} onSubmit={submit}>
            <fieldset className={shareStyles.friends}>
                <legend className={shareStyles.legend}>
                    Who can see this place?
                </legend>
                {friends.map(({ user }) => {
                    const includeNotes = chosen.get(user.id);
                    return (
                        <div key={user.id} className={shareStyles.friend}>
                            <label className={shareStyles.choice}>
                                <input
                                    type="checkbox"
                                    checked={includeNotes !== undefined}
                                    onChange={(event) =>
                                        choose(
                                            user.id,
                                            event.target.checked ? false : null,
                                        )
                                    }
                                />
                                <Avatar
                                    id={user.id}
                                    name={user.displayName}
                                    avatarKey={user.avatarKey}
                                />
                                <span className={shareStyles.names}>
                                    <span className={styles.itemTitle}>
                                        {user.displayName}
                                    </span>
                                    <span className={styles.note}>
                                        @{user.username}
                                    </span>
                                </span>
                            </label>
                            {includeNotes !== undefined && (
                                <label className={shareStyles.notes}>
                                    <input
                                        type="checkbox"
                                        aria-label={`Include my notes for ${user.displayName}`}
                                        checked={includeNotes}
                                        onChange={(event) =>
                                            choose(
                                                user.id,
                                                event.target.checked,
                                            )
                                        }
                                    />
                                    Include my notes
                                </label>
                            )}
                        </div>
                    );
                })}
            </fieldset>
            <p className={styles.note}>
                They see the photo, description, date and exact pin, but can’t
                change anything.
            </p>
            {save.error !== null && (
                <Alert tone="error">{shareMessage(save.error)}</Alert>
            )}
            <div className={styles.actions}>
                <Button
                    type="submit"
                    inline
                    busy={save.isPending}
                    busyText="Saving…"
                >
                    Save sharing
                </Button>
                <Button
                    variant="secondary"
                    inline
                    disabled={save.isPending}
                    onClick={onClose}
                >
                    Cancel
                </Button>
            </div>
        </form>
    );
};

export default ShareForm;
