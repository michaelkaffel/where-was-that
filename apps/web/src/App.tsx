import { APP_NAME } from '@wwt/shared';
import { useEffect, useState } from 'react';

type ApiStatus = 'checking' | 'ok' | 'unavailable';

const STATUS_TEXT: Record<ApiStatus, string> = {
    checking: 'Checking the API…',
    ok: 'API ok',
    unavailable: 'API unavailable',
};

// Placeholder shell until the real pages arrive: proves the app and the API
// are served together by the one Worker.
const App = () => {
    const [status, setStatus] = useState<ApiStatus>('checking');

    useEffect(() => {
        const controller = new AbortController();
        const checkApi = async () => {
            try {
                const res = await fetch('/api/health', {
                    signal: controller.signal,
                });
                setStatus(res.ok ? 'ok' : 'unavailable');
            } catch {
                if (!controller.signal.aborted) setStatus('unavailable');
            }
        };
        void checkApi();
        return () => controller.abort();
    }, []);

    return (
        <main>
            <h1>{APP_NAME}</h1>
            <p role="status">{STATUS_TEXT[status]}</p>
        </main>
    );
};

export default App;
