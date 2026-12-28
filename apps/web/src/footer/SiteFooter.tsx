import { APP_NAME } from '@wwt/shared';
import Logo from '../brand/Logo';
import styles from './SiteFooter.module.css';

/** The end of a public page (DESIGN.md, Brand kit, Pages). */
const SiteFooter = () => (
    <footer className={styles.footer}>
        <span className={styles.brand}>
            <Logo />
        </span>
        <a href="mailto:contact@where-was-that.com" className={styles.contact}>
            Contact
        </a>
        <div className={styles.small}>
            <p>
                © {new Date().getFullYear()} {APP_NAME}. Designed and built by{' '}
                <a
                    href="https://downbyriverdev.com"
                    target="_blank"
                    rel="noopener"
                >
                    Down By The River Development
                </a>
            </p>
            <p>
                Maps by{' '}
                <a href="https://protomaps.com" target="_blank" rel="noopener">
                    Protomaps
                </a>
                , ©{' '}
                <a
                    href="https://www.openstreetmap.org/copyright"
                    target="_blank"
                    rel="noopener"
                >
                    OpenStreetMap
                </a>{' '}
                contributors
            </p>
        </div>
    </footer>
);

export default SiteFooter;
