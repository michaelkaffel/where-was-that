import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import AccountForm from '../auth/AccountForm';
import { signUpWithEmail } from '../auth/api';
import AuthLayout from '../auth/AuthLayout';
import Divider from '../auth/Divider';
import styles from '../auth/forms.module.css';
import GoogleButton from '../auth/GoogleButton';
import { safeRedirect } from '../auth/redirect';
import { useSession } from '../auth/session-context';
import DemoButton from '../demo/DemoButton';
import AgeNote from '../policy/AgeNote';

const SignUp = () => {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const redirect = safeRedirect(params.get('redirect'));
    const { user } = useSession();

    const signInLink =
        redirect === '/'
            ? '/sign-in'
            : `/sign-in?redirect=${encodeURIComponent(redirect)}`;

    // Already signed in, as after Google returns here: carry on.
    // A demo starts at home, since the redirect was meant for a real account.
    if (user !== null) {
        return <Navigate to={user.isDemo === true ? '/' : redirect} replace />;
    }

    return (
        <AuthLayout
            title="Create your account"
            intro="Free, with room for 50 places."
        >
            <div className={styles.stack}>
                <AgeNote />
                <GoogleButton returnTo={redirect} />
                <Divider />
                <AccountForm
                    submit={signUpWithEmail}
                    onDone={({ email }) =>
                        void navigate('/check-email', {
                            state: { email, reason: 'signed-up' },
                        })
                    }
                />
                <DemoButton />
                <p className={styles.footer}>
                    Already have an account?{' '}
                    <Link to={signInLink}>Sign in</Link>
                </p>
            </div>
        </AuthLayout>
    );
};

export default SignUp;
