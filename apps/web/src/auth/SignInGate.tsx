import { Navigate, useLocation } from 'react-router';
import PageLayout from '../components/PageLayout';
import { useSession } from './session-context';
import SessionCheck from './SessionCheck';

/**
 * What a signed-in page shows while it has no user: the sign-in check, or,
 * once they're known to be signed out, the way to sign in and come back.
 */
const SignInGate = ({ title }: { title: string }) => {
    const { status } = useSession();
    const { pathname, search } = useLocation();
    // Not signed out, as far as anyone knows: don't send them to sign in.
    if (status !== 'ready') {
        return (
            <PageLayout title={title}>
                <SessionCheck />
            </PageLayout>
        );
    }
    const here = encodeURIComponent(`${pathname}${search}`);
    return <Navigate to={`/sign-in?redirect=${here}`} replace />;
};

export default SignInGate;
