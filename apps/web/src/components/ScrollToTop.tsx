import { useLayoutEffect } from 'react';
import {
    NavigationType,
    Outlet,
    useLocation,
    useNavigationType,
} from 'react-router';

/**
 * Opens each new page at its top, since the header's links can be followed
 * from halfway down another. Going back is left to the browser, which returns
 * to where the reader was, and a filter in the address isn't a new page.
 */
const ScrollToTop = () => {
    const { pathname } = useLocation();
    const navigationType = useNavigationType();
    useLayoutEffect(() => {
        if (navigationType !== NavigationType.Pop) window.scrollTo(0, 0);
        // Only a new path: the type also changes when a filter does.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pathname]);
    return <Outlet />;
};

export default ScrollToTop;
