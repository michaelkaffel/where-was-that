import { Link, Navigate, useSearchParams } from 'react-router';
import AuthLayout from '../auth/AuthLayout';
import styles from '../auth/forms.module.css';

/**
 * Where the verification email's link lands, after the API has checked it.
 * Success has signed the user in (the link opened a fresh page, which read
 * the new session), so it goes home; a bad or old link comes back with
 * `?error=`.
 */
const Verified = () => {
    const [params] = useSearchParams();
    const failed = params.has('error');
    if (!failed) return <Navigate to="/" replace />;

    return (
        <AuthLayout title="That link didn’t work">
            <div className={styles.stack}>
                <p>
                    Confirmation links work for 24 hours. Sign in with your
                    email and password and we’ll send you a new one.
                </p>
                <Link to="/sign-in">Sign in</Link>
            </div>
        </AuthLayout>
    );
};

export default Verified;
