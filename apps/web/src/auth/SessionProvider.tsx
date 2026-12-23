import {
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';
import { getSession } from './api';
import { type Session, SessionContext } from './session-context';

type Answer = Pick<Session, 'status' | 'user'>;

/** Asks the API; offline, timed out or with the API down, nobody knows. */
const readSession = async (): Promise<Answer> => {
    try {
        return { status: 'ready', user: await getSession() };
    } catch {
        return { status: 'unavailable', user: null };
    }
};

/** Who is signed in, read once from the API and again on `refresh()`. */
const SessionProvider = ({ children }: { children: ReactNode }) => {
    const [answer, setAnswer] = useState<Answer>({
        status: 'loading',
        user: null,
    });

    const refresh = useCallback(async () => {
        setAnswer(await readSession());
    }, []);

    useEffect(() => {
        let active = true;
        const load = async () => {
            const current = await readSession();
            if (active) setAnswer(current);
        };
        void load();
        return () => {
            active = false;
        };
    }, []);

    const value = useMemo(() => ({ ...answer, refresh }), [answer, refresh]);
    return (
        <SessionContext.Provider value={value}>
            {children}
        </SessionContext.Provider>
    );
};

export default SessionProvider;
