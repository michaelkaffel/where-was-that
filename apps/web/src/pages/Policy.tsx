import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { useSession } from '../auth/session-context';
import Logo from '../brand/Logo';
import { usePageTitle } from '../components/usePageTitle';
import SiteFooter from '../footer/SiteFooter';
import SiteHeader from '../header/SiteHeader';
import { POLICY_TITLE } from '../policy/policy';
import PolicyText from '../policy/PolicyText';
import styles from './Policy.module.css';

/** The policy on a page of its own, for signed-in people and visitors alike. */
const Policy = () => {
    usePageTitle(POLICY_TITLE);
    const { user } = useSession();
    const { hash, key } = useLocation();

    useEffect(() => {
        if (hash === '') return;
        document.getElementById(hash.slice(1))?.scrollIntoView();
        // The key too: following the same link again goes back there.
    }, [hash, key]);

    return (
        <>
            {user !== null ? (
                <SiteHeader />
            ) : (
                <header className={styles.top}>
                    <Link to="/" className={styles.brand}>
                        <Logo />
                    </Link>
                    <Link to="/" className={styles.home}>
                        Home
                    </Link>
                </header>
            )}
            <main className={styles.main}>
                <h1>{POLICY_TITLE}</h1>
                <PolicyText />
            </main>
            <SiteFooter pitch />
        </>
    );
};

export default Policy;
