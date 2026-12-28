import type { ReactNode } from 'react';
import SiteHeader from '../header/SiteHeader';
import styles from './PageLayout.module.css';
import { usePageTitle } from './usePageTitle';

type Props = {
    /** The page's heading, and its name in the browser tab. */
    title: string;
    /** For a table, which needs more than a column of text does. */
    wide?: boolean;
    children: ReactNode;
};

/** A signed-in page: the header over one column. */
const PageLayout = ({ title, wide = false, children }: Props) => {
    usePageTitle(title);
    return (
        <div className={styles.page}>
            <SiteHeader />
            <main className={wide ? styles.wide : styles.main}>
                <h1 className={styles.title}>{title}</h1>
                {children}
            </main>
        </div>
    );
};

export default PageLayout;
