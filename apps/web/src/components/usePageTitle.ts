import { APP_NAME } from '@wwt/shared';
import { useEffect } from 'react';

/** Names the page in the browser tab. */
export const usePageTitle = (title: string) => {
    useEffect(() => {
        document.title = `${title} · ${APP_NAME}`;
    }, [title]);
};
