import type { AdminUser } from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import { signOut } from '../auth/api';
import { useSession } from '../auth/session-context';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import styles from './admin.module.css';
import { adminMessage, needsRecentSignIn, useDeleteUser } from './queries';

/** Deletes someone's account for good, once their username is typed. */
const DeleteUser = ({
    user,
    onCancel,
}: {
    user: AdminUser;
    onCancel: () => void;
}) => {
    const { refresh } = useSession();
    const remove = useDeleteUser(user.id);
    const [typed, setTyped] = useState('');
    const confirmed =
        typed.trim().replace(/^@/, '').toLowerCase() === user.username;

    // The page then asks for a sign-in, and comes back to this search.
    const signInAgain = async () => {
        await signOut();
        await refresh();
    };

    return (
        <form
            className={styles.confirm}
            noValidate
            onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
                event.preventDefault();
                if (confirmed) remove.mutate();
            }}
        >
            {remove.error !== null && (
                <Alert tone="error">{adminMessage(remove.error)}</Alert>
            )}
            {needsRecentSignIn(remove.error) ? (
                <div className={styles.actions}>
                    <Button inline onClick={() => void signInAgain()}>
                        Sign in again
                    </Button>
                    <Button variant="secondary" inline onClick={onCancel}>
                        Cancel
                    </Button>
                </div>
            ) : (
                <>
                    <p>
                        Delete {user.displayName}’s account? Their places,
                        notes, photos, friends and shares go with it, at once
                        and for good. They aren’t told.
                    </p>
                    <TextField
                        label={`Type “${user.username}” to confirm`}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        // The button that opened this is gone.
                        autoFocus
                        value={typed}
                        onChange={(event) => setTyped(event.target.value)}
                    />
                    <div className={styles.actions}>
                        <Button
                            type="submit"
                            variant="danger"
                            inline
                            disabled={!confirmed}
                            busy={remove.isPending}
                            busyText="Deleting…"
                        >
                            Delete account
                        </Button>
                        <Button variant="secondary" inline onClick={onCancel}>
                            Cancel
                        </Button>
                    </div>
                </>
            )}
        </form>
    );
};

export default DeleteUser;
