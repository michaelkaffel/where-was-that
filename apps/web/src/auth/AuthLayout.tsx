import { APP_NAME } from '@wwt/shared';
import { type ReactNode, useEffect } from 'react';
import { Link } from 'react-router';
import Logo from '../brand/Logo';
import SiteFooter from '../footer/SiteFooter';
import styles from './AuthLayout.module.css';

type Props = {
    /** The page's heading, also used in the tab title. */
    title: string;
    intro?: ReactNode;
    children: ReactNode;
};

/**
 * The auth pages' layout: a brand panel beside the form on wide screens,
 * above it on phones. The panel will hold an unDraw illustration from the
 * design step (build step 9).
 */
const AuthLayout = ({ title, intro, children }: Props) => {
    useEffect(() => {
        document.title = `${title} · ${APP_NAME}`;
    }, [title]);

    return (
        <>
            <div className={styles.layout}>
                <aside className={styles.panel}>
                    <Link to="/" className={styles.brand}>
                        <Logo />
                    </Link>
                    <p className={styles.tagline}>
                        Remember every campsite, trail and overlook.
                    </p>
                </aside>
                <main className={styles.main}>
                    <div className={styles.content}>
                        <header className={styles.header}>
                            <h1 className={styles.title}>{title}</h1>
                            {intro !== undefined && (
                                <p className={styles.intro}>{intro}</p>
                            )}
                        </header>
                        {children}
                    </div>
                </main>
            </div>
            <SiteFooter pitch />
        </>
    );
};

export default AuthLayout;
