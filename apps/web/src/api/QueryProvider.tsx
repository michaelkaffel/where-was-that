import {
    MutationCache,
    QueryCache,
    QueryClient,
    QueryClientProvider,
} from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useSession } from '../auth/session-context';
import { RequestError } from './request';

/** Once more for a fault that may pass; never for a refusal. */
const retry = (failures: number, error: Error) =>
    failures < 1 &&
    error instanceof RequestError &&
    (error.status === 0 || error.status >= 500);

/** `onSignedOut` runs when the API says the session has ended. */
const createClient = (onSignedOut: () => void) => {
    const onError = (error: Error) => {
        if (error instanceof RequestError && error.status === 401) {
            onSignedOut();
        }
    };
    return new QueryClient({
        queryCache: new QueryCache({ onError }),
        mutationCache: new MutationCache({ onError }),
        defaultOptions: { queries: { retry, staleTime: 30_000 } },
    });
};

/**
 * TanStack Query's cache of API data, a new one for each signed-in user, so
 * nothing one person loaded can be shown to the next on the same device.
 */
const QueryProvider = ({ children }: { children: ReactNode }) => {
    const { user, refresh } = useSession();
    const userId = user?.id ?? null;
    const create = () => ({
        userId,
        client: createClient(() => void refresh()),
    });
    const [cache, setCache] = useState(create);
    // React re-renders at once, before any child sees the old cache.
    if (cache.userId !== userId) setCache(create());
    return (
        <QueryClientProvider client={cache.client}>
            {children}
        </QueryClientProvider>
    );
};

export default QueryProvider;
