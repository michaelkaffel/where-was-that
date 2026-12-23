import { emailSchema } from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { requestPasswordReset } from '../auth/api';
import AuthLayout from '../auth/AuthLayout';
import styles from '../auth/forms.module.css';
import { messageFor } from '../auth/messages';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';

/**
 * Asks for a reset link. The answer is the same whether or not the email has
 * an account (as the API's is), so this page can't be used to find out.
 */
const ForgotPassword = () => {
    const [email, setEmail] = useState('');
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        const parsed = emailSchema.safeParse(email);
        if (!parsed.success) {
            setError(messageFor('INVALID_EMAIL'));
            return;
        }
        setBusy(true);
        setError(null);
        const result = await requestPasswordReset(parsed.data);
        setBusy(false);
        if (result.ok) setSent(true);
        else setError(messageFor(result.code));
    };

    return (
        <AuthLayout
            title="Forgot your password?"
            intro="Enter your email and we’ll send you a link to set a new one."
        >
            <div className={styles.stack}>
                {sent ? (
                    <Alert tone="success">
                        If an account uses that email, a link is on its way. It
                        works once, for 30 minutes. Accounts made with Google
                        don’t have a password: use Continue with Google instead.
                    </Alert>
                ) : (
                    <form
                        className={styles.form}
                        noValidate
                        onSubmit={(event) => void submit(event)}
                    >
                        {error !== null && <Alert tone="error">{error}</Alert>}
                        <TextField
                            label="Email"
                            type="email"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                        />
                        <Button type="submit" busy={busy} busyText="Sending…">
                            Send the link
                        </Button>
                    </form>
                )}
                <p className={styles.footer}>
                    <Link to="/sign-in">Back to sign in</Link>
                </p>
            </div>
        </AuthLayout>
    );
};

export default ForgotPassword;
