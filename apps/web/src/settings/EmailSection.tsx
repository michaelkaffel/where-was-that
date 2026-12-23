import { emailSchema } from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import { changeEmail } from '../auth/api';
import { messageFor } from '../auth/messages';
import { rememberPendingEmail } from './pending-email';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import Section from './Section';
import styles from './Settings.module.css';

type Props = { email: string };

/**
 * Changing the email takes two links: the current address approves, then
 * the new one confirms. The email changes only then (DESIGN.md, Account
 * settings).
 */
const EmailSection = ({ email }: Props) => {
    const [newEmail, setNewEmail] = useState('');
    const [fieldError, setFieldError] = useState<string | undefined>();
    const [error, setError] = useState<string | null>(null);
    const [sentFor, setSentFor] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        const parsed = emailSchema.safeParse(newEmail);
        const message = !parsed.success
            ? 'Enter a valid email address.'
            : parsed.data === email
              ? 'That’s already your email.'
              : undefined;
        setFieldError(message);
        if (!parsed.success || message !== undefined) return;

        setBusy(true);
        const result = await changeEmail(parsed.data);
        setBusy(false);
        if (!result.ok) {
            setError(messageFor(result.code));
            return;
        }
        // So the return from either link can say which step it was.
        rememberPendingEmail(parsed.data);
        setSentFor(parsed.data);
        setNewEmail('');
    };

    return (
        <Section title="Email">
            <p>
                Your email is <span className={styles.value}>{email}</span>.
            </p>
            {sentFor !== null && (
                <Alert tone="success">
                    We’ve sent a link to {email} to approve the change. Then
                    we’ll send one to {sentFor} to confirm it. Your email stays
                    the same until both are opened.
                </Alert>
            )}
            <form
                className={styles.form}
                noValidate
                onSubmit={(event) => void submit(event)}
            >
                {error !== null && <Alert tone="error">{error}</Alert>}
                <TextField
                    label="New email"
                    type="email"
                    autoComplete="email"
                    required
                    value={newEmail}
                    error={fieldError}
                    onChange={(event) => setNewEmail(event.target.value)}
                />
                <div className={styles.actions}>
                    <Button
                        type="submit"
                        variant="secondary"
                        inline
                        busy={busy}
                        busyText="Sending…"
                    >
                        Change email
                    </Button>
                </div>
            </form>
        </Section>
    );
};

export default EmailSection;
