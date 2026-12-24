import { useMutation } from '@tanstack/react-query';
import { RequestError } from '../api/request';
import type { SessionUser } from '../auth/api';
import { messageFor } from '../auth/messages';
import Avatar from '../avatar/Avatar';
import { removeAvatar, UnreadablePhoto, uploadAvatar } from '../avatar/queries';
import Alert from '../components/Alert';
import Button from '../components/Button';
import { UNREADABLE } from '../photos/messages';
import PickPhoto from '../photos/PickPhoto';
import styles from './Settings.module.css';

type Props = { user: SessionUser; onSaved: () => Promise<void> };

const message = (error: Error) =>
    error instanceof UnreadablePhoto
        ? UNREADABLE
        : messageFor(error instanceof RequestError ? error.code : '');

/** The user's photo, saved as soon as it's chosen or removed. */
const AvatarField = ({ user, onSaved }: Props) => {
    // Busy until the session has the new photo, so the old one never shows
    // as if nothing had happened.
    const save = useMutation({ mutationFn: uploadAvatar, onSuccess: onSaved });
    const remove = useMutation({
        mutationFn: removeAvatar,
        onSuccess: onSaved,
    });
    const error = save.error ?? remove.error;
    const hasPhoto = user.avatarKey !== null;
    return (
        <div className={styles.avatar} role="group" aria-label="Your photo">
            <Avatar
                id={user.id}
                name={user.name}
                avatarKey={user.avatarKey}
                size="large"
            />
            <div className={styles.actions}>
                <PickPhoto
                    busy={save.isPending}
                    busyText="Saving…"
                    onPick={(file) => {
                        remove.reset();
                        save.mutate(file);
                    }}
                >
                    {hasPhoto ? 'Replace photo' : 'Add a photo'}
                </PickPhoto>
                {hasPhoto && (
                    <Button
                        variant="secondary"
                        inline
                        busy={remove.isPending}
                        busyText="Removing…"
                        disabled={save.isPending}
                        onClick={() => {
                            save.reset();
                            remove.mutate();
                        }}
                    >
                        Remove photo
                    </Button>
                )}
            </div>
            {error !== null && <Alert tone="error">{message(error)}</Alert>}
        </div>
    );
};

export default AvatarField;
