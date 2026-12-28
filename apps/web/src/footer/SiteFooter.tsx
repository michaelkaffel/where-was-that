import { APP_NAME } from '@wwt/shared';
import { useSession } from '../auth/session-context';
import Logo from '../brand/Logo';
import { CONTACT_EMAIL } from '../policy/policy';
import PolicyLink from '../policy/PolicyLink';
import styles from './SiteFooter.module.css';

type Props = {
    /**
     * One line about Down By The River Development, for pages that don't
     * already introduce it. Nobody signed in sees it.
     */
    pitch?: boolean;
};

/** The end of a public page (DESIGN.md, Brand kit, Pages). */
const SiteFooter = ({ pitch = false }: Props) => {
    const { status, user } = useSession();
    return (
        <footer className={styles.footer}>
            <span className={styles.brand}>
                <Logo />
            </span>
            <nav aria-label="Footer" className={styles.links}>
                <PolicyLink section="privacy">Privacy</PolicyLink>
                <PolicyLink section="accessibility">Accessibility</PolicyLink>
                <a href={`mailto:${CONTACT_EMAIL}`}>Contact</a>
            </nav>
            {pitch && status === 'ready' && user === null && (
                <p className={styles.pitch}>
                    <strong>Need a website for your business?</strong> I built
                    this one, and I’d love to hear about yours.{' '}
                    <a
                        href="https://cal.com/downbyriverdev/30min"
                        target="_blank"
                        rel="noopener"
                    >
                        Let’s talk
                    </a>
                </p>
            )}
            <div className={styles.small}>
                <p>
                    © {new Date().getFullYear()} {APP_NAME}. Designed and built
                    by{' '}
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
                    <a
                        href="https://protomaps.com"
                        target="_blank"
                        rel="noopener"
                    >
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
};

export default SiteFooter;
