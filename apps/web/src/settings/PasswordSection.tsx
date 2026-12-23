import {
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    passwordSchema,
} from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import { changePassword, requestPasswordReset } from '../auth/api';
import { messageFor } from '../auth/messages';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import Section from './Section';
import styles from './Settings.module.css';

type Props = { email: string; hasPassword: boolean };

/**
 * Changing the password needs the current one (as in v1) and signs out
 * other devices. An account without one (Google only) can set one through
 * the reset email, which proves it owns the address.
 */
const PasswordSection = ({ email, hasPassword }: Props) =>
    hasPassword ? <ChangePassword /> : <SetPassword email={email} />;

const ChangePassword = () => {
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [nextError, setNextError] = useState<string | undefined>();
    const [confirmError, setConfirmError] = useState<string | undefined>();
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);
    const [busy, setBusy] = useState(false);

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        setDone(false);
        const parsed = passwordSchema.safeParse(next);
        setNextError(
            parsed.success ? undefined : parsed.error.issues[0]?.message,
        );
        setConfirmError(
            confirm === next ? undefined : 'The passwords don’t match.',
        );
        if (!parsed.success || confirm !== next) return;
        if (current === '') {
            setError('Enter your current password.');
            return;
        }

        setBusy(true);
        const result = await changePassword(current, next);
        setBusy(false);
        if (!result.ok) {
            setError(messageFor(result.code));
            return;
        }
        setCurrent('');
        setNext('');
        setConfirm('');
        setDone(true);
    };

    return (
        <Section title="Password">
            <form
                className={styles.form}
                noValidate
                onSubmit={(event) => void submit(event)}
            >
                {error !== null && <Alert tone="error">{error}</Alert>}
                {done && (
                    <Alert tone="success">
                        Your password is changed. Your other devices are signed
                        out.
                    </Alert>
                )}
                <TextField
                    label="Current password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={current}
                    onChange={(event) => setCurrent(event.target.value)}
                />
                <TextField
                    label="New password"
                    type="password"
                    autoComplete="new-password"
                    hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
                    required
                    minLength={PASSWORD_MIN_LENGTH}
                    maxLength={PASSWORD_MAX_LENGTH}
                    value={next}
                    error={nextError}
                    onChange={(event) => setNext(event.target.value)}
                />
                <TextField
                    label="Type the new password again"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirm}
                    error={confirmError}
                    onChange={(event) => setConfirm(event.target.value)}
                />
                <div className={styles.actions}>
                    <Button
                        type="submit"
                        variant="secondary"
                        inline
                        busy={busy}
                        busyText="Saving…"
                    >
                        Change password
                    </Button>
                </div>
            </form>
        </Section>
    );
};

const SetPassword = ({ email }: { email: string }) => {
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const send = async () => {
        setError(null);
        setBusy(true);
        const result = await requestPasswordReset(email);
        setBusy(false);
        if (result.ok) setSent(true);
        else setError(messageFor(result.code));
    };

    return (
        <Section title="Password">
            <p className={styles.muted}>
                You sign in with Google, so your account has no password. To add
                one, we’ll email you a link to set it.
            </p>
            {error !== null && <Alert tone="error">{error}</Alert>}
            {sent ? (
                <Alert tone="success">
                    We’ve sent a link to {email}. It works once, for 30 minutes.
                    Setting the password signs you out everywhere, so you’ll
                    sign in again with it.
                </Alert>
            ) : (
                <div className={styles.actions}>
                    <Button
                        variant="secondary"
                        inline
                        busy={busy}
                        busyText="Sending…"
                        onClick={() => void send()}
                    >
                        Email me a link
                    </Button>
                </div>
            )}
        </Section>
    );
};

export default PasswordSection;
