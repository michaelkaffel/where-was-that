import {
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    passwordSchema,
} from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { resetPassword } from '../auth/api';
import AuthLayout from '../auth/AuthLayout';
import styles from '../auth/forms.module.css';
import { messageFor } from '../auth/messages';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';

/**
 * Where the reset email's link lands: `?token=…` from the API, or
 * `?error=INVALID_TOKEN` when the link expired or was used.
 */
const ResetPassword = () => {
    const [params] = useSearchParams();
    const token = params.get('token');
    const linkBroken = params.has('error') || token === null || token === '';

    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [expired, setExpired] = useState(linkBroken);
    const [error, setError] = useState<string | null>(null);
    const [fieldError, setFieldError] = useState<string | undefined>();
    const [confirmError, setConfirmError] = useState<string | undefined>();

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        const parsed = passwordSchema.safeParse(password);
        setFieldError(
            parsed.success ? undefined : parsed.error.issues[0]?.message,
        );
        setConfirmError(
            confirm === password ? undefined : 'The passwords don’t match.',
        );
        if (!parsed.success || confirm !== password || token === null) return;

        setBusy(true);
        const result = await resetPassword(token, password);
        setBusy(false);
        if (result.ok) setDone(true);
        else if (result.code === 'INVALID_TOKEN') setExpired(true);
        else setError(messageFor(result.code));
    };

    if (done) {
        return (
            <AuthLayout title="Password changed">
                <div className={styles.stack}>
                    <Alert tone="success">
                        Your new password is set, and every device that was
                        signed in has been signed out.
                    </Alert>
                    <Link to="/sign-in">Sign in</Link>
                </div>
            </AuthLayout>
        );
    }

    if (expired) {
        return (
            <AuthLayout title="That link has expired">
                <div className={styles.stack}>
                    <p>
                        Reset links work once, for 30 minutes. Ask for a new one
                        and use the newest email.
                    </p>
                    <Link to="/forgot-password">Send a new link</Link>
                </div>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout
            title="Set a new password"
            intro={`At least ${PASSWORD_MIN_LENGTH} characters.`}
        >
            <form
                className={styles.form}
                noValidate
                onSubmit={(event) => void submit(event)}
            >
                {error !== null && <Alert tone="error">{error}</Alert>}
                <TextField
                    label="New password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={PASSWORD_MIN_LENGTH}
                    maxLength={PASSWORD_MAX_LENGTH}
                    value={password}
                    error={fieldError}
                    onChange={(event) => setPassword(event.target.value)}
                />
                <TextField
                    label="Type it again"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirm}
                    error={confirmError}
                    onChange={(event) => setConfirm(event.target.value)}
                />
                <Button type="submit" busy={busy} busyText="Saving…">
                    Set password
                </Button>
            </form>
        </AuthLayout>
    );
};

export default ResetPassword;
