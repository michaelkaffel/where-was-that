import { useRef, useState } from 'react';
import { startDemo } from '../auth/api';
import { messageFor } from '../auth/messages';
import { useSession } from '../auth/session-context';
import Alert from '../components/Alert';
import Button from '../components/Button';
import { reportClientError } from '../errors/report';
import { checkVisitor } from './turnstile';

type Props = {
    variant?: 'primary' | 'secondary';
    inline?: boolean;
};

/** "Try the demo": a private, temporary account, with nothing to fill in. */
const DemoButton = ({ variant = 'secondary', inline = false }: Props) => {
    const { refresh } = useSession();
    const challenge = useRef<HTMLDivElement>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const start = async () => {
        if (challenge.current === null) return;
        setBusy(true);
        setError(null);
        let token: string;
        try {
            token = await checkVisitor(challenge.current);
        } catch (error) {
            // The visitor only learns that it failed; the log gets why.
            void reportClientError('handled', error);
            setError(messageFor('DEMO_CHECK_FAILED'));
            setBusy(false);
            return;
        }
        const result = await startDemo(token);
        if (!result.ok) {
            setError(messageFor(result.code));
            setBusy(false);
            return;
        }
        // The page this is on shows the dashboard, or goes to it.
        await refresh();
    };

    return (
        <>
            {error !== null && <Alert tone="error">{error}</Alert>}
            <Button
                variant={variant}
                inline={inline}
                busy={busy}
                busyText="Setting up your demo…"
                onClick={() => void start()}
            >
                Try the demo
            </Button>
            {/* Empty unless Turnstile wants a box ticked. */}
            <div ref={challenge} />
        </>
    );
};

export default DemoButton;
