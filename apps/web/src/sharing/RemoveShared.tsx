import type { SharedPlace } from '@wwt/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import Button from '../components/Button';
import ConfirmDelete from '../components/ConfirmDelete';
import styles from '../places/places.module.css';
import { sharedWithMePath } from './paths';
import { shareMessage, useForgetShared, useRemoveShared } from './queries';

/** Takes a friend's place out of "Shared with me", after confirming. */
const RemoveShared = ({ place }: { place: SharedPlace }) => {
    const remove = useRemoveShared(place.id);
    const forget = useForgetShared();
    const navigate = useNavigate();
    const [asking, setAsking] = useState(false);

    const leave = async () => {
        await navigate(sharedWithMePath(), { replace: true });
        await forget(place.id);
    };

    if (!asking) {
        return (
            <div className={styles.actions}>
                <Button
                    variant="quietDanger"
                    inline
                    onClick={() => setAsking(true)}
                >
                    Remove from Shared with me…
                </Button>
            </div>
        );
    }
    return (
        <ConfirmDelete
            question={`Remove “${place.title}” from Shared with me? To see it again, ${place.owner.displayName} would have to share it again.`}
            confirmText="Remove"
            busyText="Removing…"
            error={remove.error === null ? null : shareMessage(remove.error)}
            busy={remove.isPending}
            onConfirm={() =>
                remove.mutate(undefined, { onSuccess: () => void leave() })
            }
            onCancel={() => {
                remove.reset();
                setAsking(false);
            }}
        />
    );
};

export default RemoveShared;
