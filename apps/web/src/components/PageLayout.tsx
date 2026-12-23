import { APP_NAME } from '@wwt/shared';
import { type ReactNode, useEffect } from 'react';
import { Link } from 'react-router';
import styles from './PageLayout.module.css';

type Props = {
    /** The page's heading, and its name in the browser tab. */
    title: string;
    children: ReactNode;
};

/** A signed-in page: the brand header over one column. */
const PageLayout = ({ title, children }: Props) => {
    useEffect(() => {
        document.title = `${title} · ${APP_NAME}`;
    }, [title]);
    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <Link to="/" className={styles.brand}>
                    {APP_NAME}
                </Link>
                <Link to="/" className={styles.headerLink}>
                    Back home
                </Link>
            </header>
            <main className={styles.main}>
                <h1 className={styles.title}>{title}</h1>
                {children}
            </main>
        </div>
    );
};

export default PageLayout;
