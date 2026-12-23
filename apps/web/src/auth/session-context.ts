import { createContext, useContext } from 'react';
import type { SessionUser } from './api';

export type Session = {
    /**
     * `loading` until the first answer from the API; `unavailable` when the
     * latest check failed, so nobody knows whether the user is signed in.
     */
    status: 'loading' | 'ready' | 'unavailable';
    /** Null also while loading or unavailable: signed out only when `ready`. */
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
