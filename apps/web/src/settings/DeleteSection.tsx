import { type SubmitEvent, useState } from 'react';
import { deleteAccount, SETTINGS_PATH, startGoogleSignIn } from '../auth/api';
import { messageFor } from '../auth/messages';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import Section from './Section';
import styles from './Settings.module.css';

/** What the person types to confirm. */
export const CONFIRM_WORD = 'delete';

/** Where a fresh Google sign-in returns, to finish deleting. */
export const REAUTH_FOR_DELETE = `${SETTINGS_PATH}?reauth=delete`;

type Props = {
    hasPassword: boolean;
    /** Back from signing in with Google again: the next five minutes count. */
    reauthenticated: boolean;
    onDeleted: () => Promise<void>;
};

/**
 * Deleting is immediate, with no grace period. The person proves it's them
 * (the password, or a fresh Google sign-in) and types a confirmation
 * (DESIGN.md, Account settings).
 */
const DeleteSection = ({ hasPassword, reauthenticated, onDeleted }: Props) => {
    const [open, setOpen] = useState(reauthenticated);
    const [password, setPassword] = useState('');
    const [typed, setTyped] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const needsGoogle = !hasPassword && !reauthenticated;
    const confirmed = typed.trim().toLowerCase() === CONFIRM_WORD;

    const reauthenticate = async () => {
        setError(null);
        setBusy(true);
        const result = await startGoogleSignIn(REAUTH_FOR_DELETE);
        if (!result.ok) {
            setBusy(false);
            setError(messageFor(result.code));
        }
    };

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        if (!confirmed) return;
        if (hasPassword && password === '') {
            setError('Enter your password.');
            return;
        }
        setBusy(true);
        const result = await deleteAccount(hasPassword ? password : undefined);
        if (!result.ok) {
            setBusy(false);
            setError(messageFor(result.code));
            return;
        }
        await onDeleted();
    };

    return (
        <Section title="Delete account" danger>
            <p>
                Deleting your account removes your places, notes, photos,
                categories, friends, shares and activity, at once and for good.
                Copies of your places that friends saved stay with them.
            </p>
            {!open ? (
                <div className={styles.actions}>
                    <Button
                        variant="danger"
                        inline
                        onClick={() => setOpen(true)}
                    >
                        Delete my account…
                    </Button>
                </div>
            ) : needsGoogle ? (
                <>
                    {error !== null && <Alert tone="error">{error}</Alert>}
                    <p>
                        First, sign in with Google again to show it’s you.
                        You’ll come back here, with 5 minutes to finish.
                    </p>
                    <div className={styles.actions}>
                        <Button
                            variant="secondary"
                            inline
                            busy={busy}
                            busyText="Opening Google…"
                            onClick={() => void reauthenticate()}
                        >
                            Sign in with Google again
                        </Button>
                        <Button
                            variant="secondary"
                            inline
                            onClick={() => setOpen(false)}
                        >
                            Cancel
                        </Button>
                    </div>
                </>
            ) : (
                <form
                    className={styles.form}
                    noValidate
                    onSubmit={(event) => void submit(event)}
                >
                    {error !== null && <Alert tone="error">{error}</Alert>}
                    {hasPassword && (
                        <TextField
                            label="Your password"
                            type="password"
                            autoComplete="current-password"
                            required
                            value={password}
                            onChange={(event) =>
                                setPassword(event.target.value)
                            }
                        />
                    )}
                    <TextField
                        label={`Type “${CONFIRM_WORD}” to confirm`}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        value={typed}
                        onChange={(event) => setTyped(event.target.value)}
                    />
                    <div className={styles.actions}>
                        <Button
                            type="submit"
                            variant="danger"
                            inline
                            disabled={!confirmed}
                            busy={busy}
                            busyText="Deleting…"
                        >
                            Delete my account
                        </Button>
                        <Button
                            variant="secondary"
                            inline
                            onClick={() => setOpen(false)}
                        >
                            Cancel
                        </Button>
                    </div>
                </form>
            )}
        </Section>
    );
};

export default DeleteSection;
