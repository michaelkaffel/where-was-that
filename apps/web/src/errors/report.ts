import {
    type ClientErrorReport,
    type ClientErrorSource,
    MAX_CLIENT_ERROR_REPORTS,
} from '@wwt/shared';

// Sends browser errors to the API, which logs them for Workers Issues
// (DESIGN.md, Monitoring). Reporting must never cause errors of its own, so
// every failure here is swallowed.

const sent = new Set<string>();

const describe = (value: unknown): { message: string; stack?: string } => {
    if (value instanceof Error) {
        return {
            message: value.message || value.name,
            stack: value.stack?.slice(0, 8000),
        };
    }
    return { message: String(value) || 'Unknown error' };
};

/**
 * Reports one error, at most once per message and stack, and at most
 * MAX_CLIENT_ERROR_REPORTS per page load.
 */
export const reportClientError = async (
    source: ClientErrorSource,
    value: unknown,
): Promise<void> => {
    const { message, stack } = describe(value);
    const key = `${message}\n${stack ?? ''}`;
    if (sent.has(key) || sent.size >= MAX_CLIENT_ERROR_REPORTS) return;
    sent.add(key);

    const report: ClientErrorReport = {
        source,
        message: message.slice(0, 1000),
        stack,
        // The path only: query strings can hold search text and locations.
        path: window.location.pathname.slice(0, 500),
    };
    try {
        await fetch('/api/client-errors', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(report),
            // Lets the report finish if the page is closing.
            keepalive: true,
        });
    } catch {
        // Offline or the API is down: the error is lost, which is acceptable.
    }
};

/** Reports uncaught exceptions and unhandled promise rejections. */
export const installErrorReporting = (): void => {
    window.addEventListener('error', (event) => {
        void reportClientError('error', event.error ?? event.message);
    });
    window.addEventListener('unhandledrejection', (event) => {
        void reportClientError('unhandledrejection', event.reason);
    });
};

/** Forgets what was sent, for tests. */
export const resetErrorReporting = (): void => {
    sent.clear();
};
