import {
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';
import { getSession, type SessionUser } from './api';
import { type Session, SessionContext } from './session-context';

/** The signed-in user; offline or with the API down, treated as signed out. */
const readSession = async (): Promise<SessionUser | null> => {
    try {
        return await getSession();
    } catch {
        return null;
    }
};

/** Who is signed in, read once from the API and again on `refresh()`. */
const SessionProvider = ({ children }: { children: ReactNode }) => {
    const [status, setStatus] = useState<Session['status']>('loading');
    const [user, setUser] = useState<SessionUser | null>(null);

    const refresh = useCallback(async () => {
        setUser(await readSession());
        setStatus('ready');
    }, []);

    useEffect(() => {
        let active = true;
        const load = async () => {
            const current = await readSession();
            if (!active) return;
            setUser(current);
            setStatus('ready');
        };
        void load();
        return () => {
            active = false;
        };
    }, []);

    const value = useMemo(
        () => ({ status, user, refresh }),
        [status, user, refresh],
    );
    return (
        <SessionContext.Provider value={value}>
            {children}
        </SessionContext.Provider>
    );
};

export default SessionProvider;
