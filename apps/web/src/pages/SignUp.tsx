import {
    displayNameSchema,
    emailSchema,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    passwordSchema,
    usernameSchema,
} from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { signUpWithEmail } from '../auth/api';
import AuthLayout from '../auth/AuthLayout';
import Divider from '../auth/Divider';
import styles from '../auth/forms.module.css';
import GoogleButton from '../auth/GoogleButton';
import { messageFor } from '../auth/messages';
import { safeRedirect } from '../auth/redirect';
import { useSession } from '../auth/session-context';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import DemoButton from '../demo/DemoButton';

type Fields = {
    name: string;
    username: string;
    email: string;
    password: string;
};
type FieldErrors = Partial<Record<keyof Fields, string>>;

/** The shared schemas' checks, so the form refuses what the API would. */
const check = (fields: Fields): FieldErrors => {
    const errors: FieldErrors = {};
    if (!displayNameSchema.safeParse(fields.name).success) {
        errors.name = 'Enter your name (up to 50 characters).';
    }
    const username = usernameSchema.safeParse(fields.username);
    if (!username.success) {
        errors.username =
            'Use 3 to 30 lowercase letters, numbers, underscores and dots.';
    }
    if (!emailSchema.safeParse(fields.email).success) {
        errors.email = 'Enter a valid email address.';
    }
    const password = passwordSchema.safeParse(fields.password);
    if (!password.success) {
        errors.password = password.error.issues[0]?.message;
    }
    return errors;
};

const SignUp = () => {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const redirect = safeRedirect(params.get('redirect'));
    const { user } = useSession();

    const [fields, setFields] = useState<Fields>({
        name: '',
        username: '',
        email: '',
        password: '',
    });
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const set = (name: keyof Fields) => (value: string) => {
        setFields((current) => ({ ...current, [name]: value }));
        setFieldErrors((current) => ({ ...current, [name]: undefined }));
    };

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        const errors = check(fields);
        setFieldErrors(errors);
        if (Object.values(errors).some((value) => value !== undefined)) return;

        setBusy(true);
        const email = emailSchema.parse(fields.email);
        const result = await signUpWithEmail({
            name: displayNameSchema.parse(fields.name),
            username: usernameSchema.parse(fields.username),
            email,
            password: fields.password,
        });
        setBusy(false);
        if (result.ok) {
            void navigate('/check-email', {
                state: { email, reason: 'signed-up' },
            });
            return;
        }
        if (
            result.code.startsWith('USERNAME_') ||
            result.code === 'INVALID_USERNAME'
        ) {
            setFieldErrors({ username: messageFor(result.code) });
            return;
        }
        setError(messageFor(result.code));
    };

    const signInLink =
        redirect === '/'
            ? '/sign-in'
            : `/sign-in?redirect=${encodeURIComponent(redirect)}`;

    // Already signed in, as after Google returns here: carry on.
    // A demo starts at home, since the redirect was meant for a real account.
    if (user !== null && !busy) {
        return <Navigate to={user.isDemo === true ? '/' : redirect} replace />;
    }

    return (
        <AuthLayout
            title="Create your account"
            intro="Free, with room for 50 places."
        >
            <div className={styles.stack}>
                <GoogleButton returnTo={redirect} />
                <Divider />
                <form
                    className={styles.form}
                    noValidate
                    onSubmit={(event) => void submit(event)}
                >
                    {error !== null && <Alert tone="error">{error}</Alert>}
                    <TextField
                        label="Your name"
                        autoComplete="name"
                        required
                        maxLength={50}
                        value={fields.name}
                        error={fieldErrors.name}
                        onChange={(event) => set('name')(event.target.value)}
                    />
                    <TextField
                        label="Username"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        maxLength={30}
                        hint="How friends find you. You can change it later."
                        value={fields.username}
                        error={fieldErrors.username}
                        onChange={(event) =>
                            set('username')(event.target.value)
                        }
                    />
                    <TextField
                        label="Email"
                        type="email"
                        autoComplete="email"
                        required
                        value={fields.email}
                        error={fieldErrors.email}
                        onChange={(event) => set('email')(event.target.value)}
                    />
                    <TextField
                        label="Password"
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={PASSWORD_MIN_LENGTH}
                        maxLength={PASSWORD_MAX_LENGTH}
                        hint={`At least ${PASSWORD_MIN_LENGTH} characters. A short phrase works well.`}
                        value={fields.password}
                        error={fieldErrors.password}
                        onChange={(event) =>
                            set('password')(event.target.value)
                        }
                    />
                    <Button
                        type="submit"
                        busy={busy}
                        busyText="Creating your account…"
                    >
                        Create account
                    </Button>
                </form>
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
