import { useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import { useSession } from './session-context';
import styles from './SessionCheck.module.css';

/**
 * What a page shows until it knows who is signed in: that it's checking, or
 * that the check failed, with a way to try again. Nothing once it's known.
 */
const SessionCheck = () => {
    const { status, refresh } = useSession();
    const [busy, setBusy] = useState(false);

    const retry = async () => {
        setBusy(true);
        await refresh();
        setBusy(false);
    };

    if (status === 'loading') return <p>Checking your sign-in…</p>;
    if (status === 'ready') return null;
    return (
        <div className={styles.failed}>
            <Alert tone="error">
                Couldn’t check whether you’re signed in. Check your connection
                and try again.
            </Alert>
            <Button
                inline
                busy={busy}
                busyText="Checking…"
                onClick={() => void retry()}
            >
                Try again
            </Button>
        </div>
    );
};

export default SessionCheck;
