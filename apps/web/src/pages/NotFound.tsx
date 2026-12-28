import { APP_NAME } from '@wwt/shared';
import { useEffect } from 'react';
import { Link } from 'react-router';
import SiteFooter from '../footer/SiteFooter';
import styles from './Home.module.css';

const NotFound = () => {
    useEffect(() => {
        document.title = `Page not found · ${APP_NAME}`;
    }, []);
    return (
        <div className={styles.page}>
            <main className={styles.home}>
                <h1>Page not found</h1>
                <p>
                    Nothing lives at this address. <Link to="/">Go home</Link>
                </p>
            </main>
            <SiteFooter pitch />
        </div>
    );
};

export default NotFound;
