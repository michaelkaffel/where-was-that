import { type SubmitEvent, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { signInWithEmail } from '../auth/api';
import AuthLayout from '../auth/AuthLayout';
import Divider from '../auth/Divider';
import styles from '../auth/forms.module.css';
import GoogleButton from '../auth/GoogleButton';
import { googleMessageFor, messageFor } from '../auth/messages';
import { safeRedirect } from '../auth/redirect';
import { useSession } from '../auth/session-context';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import DemoButton from '../demo/DemoButton';
import PolicyLink from '../policy/PolicyLink';

const SignIn = () => {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const { user, refresh } = useSession();
    const redirect = safeRedirect(params.get('redirect'));
    // A failed Google sign-in returns here with the reason.
    const googleError = params.get('error');

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(
        googleError === null ? null : googleMessageFor(googleError),
    );

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        const result = await signInWithEmail(email, password);
        if (result.ok) {
            await refresh();
            void navigate(redirect, { replace: true });
            return;
        }
        setBusy(false);
        if (result.code === 'EMAIL_NOT_VERIFIED') {
            // The API has sent a fresh link.
            void navigate('/check-email', {
                state: { email, reason: 'unverified' },
            });
            return;
        }
        setError(messageFor(result.code));
    };

    const signUpLink =
        redirect === '/'
            ? '/sign-up'
            : `/sign-up?redirect=${encodeURIComponent(redirect)}`;

    // Already signed in, as after Google returns here: carry on.
    // A demo starts at home, since the redirect was meant for a real account.
    if (user !== null && !busy) {
        return <Navigate to={user.isDemo === true ? '/' : redirect} replace />;
    }

    return (
        <AuthLayout title="Welcome back" intro="Sign in to see your places.">
            <div className={styles.stack}>
                <GoogleButton returnTo={redirect} />
                <Divider />
                <form
                    className={styles.form}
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
                    <TextField
                        label="Password"
                        type="password"
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        labelAside={
                            <Link
                                to="/forgot-password"
                                className={styles.smallLink}
                            >
                                Forgot password?
                            </Link>
                        }
                    />
                    <Button type="submit" busy={busy} busyText="Signing in…">
                        Sign in
                    </Button>
                </form>
                <DemoButton />
                <p className={styles.footer}>
                    New here? <Link to={signUpLink}>Create an account</Link>
                    <br />
                    Accounts are for people 18 or older. See our{' '}
                    <PolicyLink section="privacy">privacy policy</PolicyLink>.
                </p>
            </div>
        </AuthLayout>
    );
};

export default SignIn;
