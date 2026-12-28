import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import AccountForm, { type AccountFields } from '../auth/AccountForm';
import { keepDemo } from '../auth/api';
import AuthLayout from '../auth/AuthLayout';
import Divider from '../auth/Divider';
import styles from '../auth/forms.module.css';
import GoogleButton from '../auth/GoogleButton';
import { googleMessageFor } from '../auth/messages';
import { useSession } from '../auth/session-context';
import SessionCheck from '../auth/SessionCheck';
import Alert from '../components/Alert';
import Button from '../components/Button';
import AgeNote from '../policy/AgeNote';

const TITLE = 'Keep your demo';

/**
 * Turns the demo into a real account (DESIGN.md, Demo mode, Keeping a demo).
 * The emailed link and a failed Google sign-in return here with `?error=`,
 * the link perhaps on a device that isn't in the demo.
 */
const KeepDemo = () => {
    const [params] = useSearchParams();
    const { status, user } = useSession();
    const [sentTo, setSentTo] = useState<string | null>(null);
    // Kept, so a mistyped address can be fixed without starting over.
    const [fields, setFields] = useState<AccountFields | null>(null);

    const error = params.get('error');
    const alert = error !== null && (
        <Alert tone="error">{googleMessageFor(error)}</Alert>
    );

    if (status !== 'ready') {
        return (
            <AuthLayout title={TITLE}>
                <SessionCheck />
            </AuthLayout>
        );
    }

    if (user === null) {
        return (
            <AuthLayout title={TITLE}>
                <div className={styles.stack}>
                    {alert}
                    <p>
                        You’re not in a demo on this device. If you’ve already
                        confirmed your email, sign in to your account.
                    </p>
                    <Link to="/sign-in">Sign in</Link>
                    <Link to="/sign-up">Create an account</Link>
                </div>
            </AuthLayout>
        );
    }

    if (user.isDemo !== true) return <Navigate to="/" replace />;

    if (sentTo !== null) {
        return (
            <AuthLayout
                title="Check your email"
                intro="One more step: confirm your email address."
            >
                <div className={styles.stack}>
                    <p>
                        We sent a link to <strong>{sentTo}</strong>. Open it to
                        turn this demo into your account. It works for up to 24
                        hours, and until then you can carry on with the demo.
                    </p>
                    <p className={styles.footer}>
                        Nothing there? Check your spam folder, or go back to
                        check the address and send it again.
                    </p>
                    <Button variant="secondary" onClick={() => setSentTo(null)}>
                        Go back
                    </Button>
                    <Link to="/">Back to the demo</Link>
                </div>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout
            title={TITLE}
            intro="Create a free account, and everything you’ve added comes with you."
        >
            <div className={styles.stack}>
                {alert}
                <p>
                    The sample places go, along with anything you changed on
                    them, and so do the demo friends. A free account has room
                    for 50 places.
                </p>
                <AgeNote />
                <GoogleButton returnTo="/?kept=demo" keepDemo />
                <Divider />
                <AccountForm
                    initial={fields ?? undefined}
                    submit={keepDemo}
                    onDone={(sent) => {
                        setFields(sent);
                        setSentTo(sent.email);
                    }}
                />
                <Link to="/">Back to the demo</Link>
            </div>
        </AuthLayout>
    );
};

export default KeepDemo;
