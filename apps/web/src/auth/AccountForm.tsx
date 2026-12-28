import {
    displayNameSchema,
    emailSchema,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    passwordSchema,
    usernameSchema,
} from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import type { AuthResult } from './api';
import styles from './forms.module.css';
import { messageFor } from './messages';

export type AccountFields = {
    name: string;
    username: string;
    email: string;
    password: string;
};
type FieldErrors = Partial<Record<keyof AccountFields, string>>;

/** The shared schemas' checks, so the form refuses what the API would. */
const check = (fields: AccountFields): FieldErrors => {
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

const EMPTY: AccountFields = {
    name: '',
    username: '',
    email: '',
    password: '',
};

type Props = {
    initial?: AccountFields;
    /** Sends the checked fields to the API. */
    submit: (fields: AccountFields) => Promise<AuthResult>;
    /** Called with what was sent, once the API has taken it. */
    onDone: (fields: AccountFields) => void;
};

/** The fields of a new account, for signing up and for keeping a demo. */
const AccountForm = ({ initial = EMPTY, submit, onDone }: Props) => {
    const [fields, setFields] = useState(initial);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const set = (name: keyof AccountFields) => (value: string) => {
        setFields((current) => ({ ...current, [name]: value }));
        setFieldErrors((current) => ({ ...current, [name]: undefined }));
    };

    const send = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        const errors = check(fields);
        setFieldErrors(errors);
        if (Object.values(errors).some((value) => value !== undefined)) return;

        setBusy(true);
        const checked = {
            name: displayNameSchema.parse(fields.name),
            username: usernameSchema.parse(fields.username),
            email: emailSchema.parse(fields.email),
            password: fields.password,
        };
        const result = await submit(checked);
        setBusy(false);
        if (result.ok) {
            onDone(checked);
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

    return (
        <form
            className={styles.form}
            noValidate
            onSubmit={(event) => void send(event)}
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
                onChange={(event) => set('username')(event.target.value)}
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
                onChange={(event) => set('password')(event.target.value)}
            />
            <Button type="submit" busy={busy} busyText="Creating your account…">
                Create account
            </Button>
        </form>
    );
};

export default AccountForm;
