import type { RouteObject } from 'react-router';
import ScrollToTop from './components/ScrollToTop';
import AddPlace from './pages/AddPlace';
import Admin from './pages/Admin';
import CheckEmail from './pages/CheckEmail';
import ForgotPassword from './pages/ForgotPassword';
import Friends from './pages/Friends';
import Home from './pages/Home';
import InvitePage from './pages/InvitePage';
import KeepDemo from './pages/KeepDemo';
import NotFound from './pages/NotFound';
import Notifications from './pages/Notifications';
import PlacePage from './pages/PlacePage';
import Policy from './pages/Policy';
import ResetPassword from './pages/ResetPassword';
import Settings from './pages/Settings';
import SharedPlacePage from './pages/SharedPlacePage';
import SharedWithMe from './pages/SharedWithMe';
import SignIn from './pages/SignIn';
import SignUp from './pages/SignUp';
import Verified from './pages/Verified';
import { POLICY_PATH } from './policy/policy';

/**
 * The app's pages. The auth paths are fixed by the API: emails link to
 * /verified and /reset-password, and Google failures return to /sign-in,
 * or to /keep-demo, as does a demo's confirmation link that fails
 * (DESIGN.md, Authentication, Auth pages).
 */
export const routes: RouteObject[] = [
    {
        element: <ScrollToTop />,
        children: [
            { path: '/', element: <Home /> },
            { path: '/sign-in', element: <SignIn /> },
            { path: '/sign-up', element: <SignUp /> },
            { path: '/check-email', element: <CheckEmail /> },
            { path: '/verified', element: <Verified /> },
            { path: '/forgot-password', element: <ForgotPassword /> },
            { path: '/reset-password', element: <ResetPassword /> },
            { path: '/keep-demo', element: <KeepDemo /> },
            { path: '/settings', element: <Settings /> },
            { path: '/friends', element: <Friends /> },
            { path: '/notifications', element: <Notifications /> },
            { path: '/invite', element: <InvitePage /> },
            { path: '/places/new', element: <AddPlace /> },
            { path: '/places/:id', element: <PlacePage /> },
            { path: '/shared', element: <SharedWithMe /> },
            { path: '/shared/:id', element: <SharedPlacePage /> },
            { path: '/admin', element: <Admin /> },
            { path: POLICY_PATH, element: <Policy /> },
            { path: '*', element: <NotFound /> },
        ],
    },
];
