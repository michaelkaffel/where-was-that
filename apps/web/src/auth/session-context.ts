import { createContext, useContext } from 'react';
import type { SessionUser } from './api';

export type Session = {
    /** `loading` until the first answer from the API. */
    status: 'loading' | 'ready';
    user: SessionUser | null;
    /** Asks the API again, after signing in or out. */
    refresh: () => Promise<void>;
};

export const SessionContext = createContext<Session | null>(null);

export const useSession = (): Session => {
    const session = useContext(SessionContext);
    if (session === null) {
        throw new Error('useSession needs a SessionProvider above it');
    }
    return session;
};
