import { useState } from 'react';
import { linkGoogle, unlinkSignInMethod } from '../auth/api';
import { messageFor } from '../auth/messages';
import Alert from '../components/Alert';
import Button from '../components/Button';
import Section from './Section';
import styles from './Settings.module.css';

type Props = {
    /** The Google link's row id, or null when Google isn't linked. */
    googleId: string | null;
    hasPassword: boolean;
    onUnlinked: () => Promise<void>;
};

/**
 * Linking goes through Google like a sign-in and returns here. Unlinking
 * needs a recent sign-in, and the last way to sign in can't be unlinked
 * (DESIGN.md, Account settings).
 */
const GoogleSection = ({ googleId, hasPassword, onUnlinked }: Props) => {
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const link = async () => {
        setError(null);
        setBusy(true);
        const result = await linkGoogle();
        // On success the browser is on its way to Google.
        if (!result.ok) {
            setBusy(false);
            setError(messageFor(result.code));
        }
    };

    const unlink = async (id: string) => {
        setError(null);
        setBusy(true);
        const result = await unlinkSignInMethod(id);
        setBusy(false);
        if (!result.ok) {
            setError(messageFor(result.code));
            return;
        }
        await onUnlinked();
    };

    return (
        <Section title="Google">
            {error !== null && <Alert tone="error">{error}</Alert>}
            {googleId === null ? (
                <>
                    <p className={styles.muted}>
                        Link your Google account to sign in with it. It must use
                        the same email as your account here.
                    </p>
                    <div className={styles.actions}>
                        <Button
                            variant="secondary"
                            inline
                            busy={busy}
                            busyText="Opening Google…"
                            onClick={() => void link()}
                        >
                            Link Google
                        </Button>
                    </div>
                </>
            ) : hasPassword ? (
                <>
                    <p>Google is linked: you can sign in with it.</p>
                    <div className={styles.actions}>
                        <Button
                            variant="secondary"
                            inline
                            busy={busy}
                            busyText="Unlinking…"
                            onClick={() => void unlink(googleId)}
                        >
                            Unlink Google
                        </Button>
                    </div>
                </>
            ) : (
                <p>
                    You sign in with Google. To unlink it, first add a password
                    above, so you can still sign in.
                </p>
            )}
        </Section>
    );
};

export default GoogleSection;
