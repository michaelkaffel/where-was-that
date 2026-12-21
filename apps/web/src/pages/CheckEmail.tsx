import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { resendVerification } from '../auth/api';
import AuthLayout from '../auth/AuthLayout';
import styles from '../auth/forms.module.css';
import { messageFor } from '../auth/messages';
import Alert from '../components/Alert';
import Button from '../components/Button';

type State = { email?: unknown; reason?: unknown } | null;

/** Seconds between resends; the API rate-limits as well. */
const RESEND_WAIT = 60;

/**
 * After sign-up, or a sign-in to an account that isn't verified yet. The
 * email comes from the page that sent us here (router state, not the URL,
 * so it stays out of logs and history).
 */
const CheckEmail = () => {
    const state = useLocation().state as State;
    const email = typeof state?.email === 'string' ? state.email : null;
    const unverified = state?.reason === 'unverified';

    const [wait, setWait] = useState(0);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (wait === 0) return;
        const timer = setTimeout(() => setWait(wait - 1), 1000);
        return () => clearTimeout(timer);
    }, [wait]);

    const resend = async () => {
        if (email === null) return;
        setError(null);
        setSent(false);
        setWait(RESEND_WAIT);
        const result = await resendVerification(email);
        if (result.ok) setSent(true);
        else setError(messageFor(result.code));
    };

    return (
        <AuthLayout
            title="Check your email"
            intro={
                unverified
                    ? 'Confirm your email address before signing in. We’ve sent you a new link.'
                    : 'One more step: confirm your email address.'
            }
        >
            <div className={styles.stack}>
                <p>
                    We sent a link to{' '}
                    {email === null ? (
                        'your email address'
                    ) : (
                        <strong>{email}</strong>
                    )}
                    . Open it on this device to finish signing in. It works for
                    24 hours.
                </p>
                <p className={styles.footer}>
                    Nothing there? Check your spam folder, or send it again.
                </p>
                {sent && <Alert tone="success">Sent. Check your inbox.</Alert>}
                {error !== null && <Alert tone="error">{error}</Alert>}
                {email !== null && (
                    <Button
                        variant="secondary"
                        disabled={wait > 0}
                        onClick={() => void resend()}
                    >
                        {wait > 0
                            ? `Send again in ${wait}s`
                            : 'Send the link again'}
                    </Button>
                )}
                <p className={styles.footer}>
                    Wrong address? <Link to="/sign-up">Sign up again</Link>
                </p>
            </div>
        </AuthLayout>
    );
};

export default CheckEmail;
