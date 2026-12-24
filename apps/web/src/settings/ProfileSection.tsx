import { displayNameSchema, usernameSchema } from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import { type SessionUser, updateProfile } from '../auth/api';
import { messageFor } from '../auth/messages';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import AvatarField from './AvatarField';
import Section from './Section';
import styles from './Settings.module.css';

type Props = { user: SessionUser; onSaved: () => Promise<void> };

/**
 * Photo, display name and username. The username can change at any time; the old
 * one is free for anyone at once (DESIGN.md, Account settings).
 */
const ProfileSection = ({ user, onSaved }: Props) => {
    const [name, setName] = useState(user.name);
    const [username, setUsername] = useState(user.username);
    const [nameError, setNameError] = useState<string | undefined>();
    const [usernameError, setUsernameError] = useState<string | undefined>();
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const [busy, setBusy] = useState(false);

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        setSaved(false);
        const parsedName = displayNameSchema.safeParse(name);
        const parsedUsername = usernameSchema.safeParse(username);
        setNameError(
            parsedName.success ? undefined : 'Use 1 to 50 characters.',
        );
        setUsernameError(
            parsedUsername.success
                ? undefined
                : parsedUsername.error.issues[0]?.message,
        );
        if (!parsedName.success || !parsedUsername.success) return;

        // Only what changed, so an unchanged username isn't checked again.
        const changes = {
            ...(parsedName.data !== user.name && { name: parsedName.data }),
            ...(parsedUsername.data !== user.username && {
                username: parsedUsername.data,
            }),
        };
        if (Object.keys(changes).length === 0) {
            setSaved(true);
            return;
        }

        setBusy(true);
        const result = await updateProfile(changes);
        setBusy(false);
        if (!result.ok) {
            setError(messageFor(result.code));
            return;
        }
        setName(parsedName.data);
        setUsername(parsedUsername.data);
        setSaved(true);
        await onSaved();
    };

    return (
        <Section title="Profile">
            <AvatarField user={user} onSaved={onSaved} />
            <form
                className={styles.form}
                noValidate
                onSubmit={(event) => void submit(event)}
            >
                {error !== null && <Alert tone="error">{error}</Alert>}
                {saved && <Alert tone="success">Your profile is saved.</Alert>}
                <TextField
                    label="Name"
                    hint="How friends see you."
                    autoComplete="name"
                    required
                    maxLength={50}
                    value={name}
                    error={nameError}
                    onChange={(event) => setName(event.target.value)}
                />
                <TextField
                    label="Username"
                    hint="How friends find you. Letters, numbers, underscores and dots."
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    maxLength={30}
                    value={username}
                    error={usernameError}
                    onChange={(event) => setUsername(event.target.value)}
                />
                <div className={styles.actions}>
                    <Button type="submit" inline busy={busy} busyText="Saving…">
                        Save profile
                    </Button>
                </div>
            </form>
        </Section>
    );
};

export default ProfileSection;
