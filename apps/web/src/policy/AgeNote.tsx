import styles from './Policy.module.css';
import PolicyLink from './PolicyLink';

/** Wherever an account can be made (DESIGN.md, Brand kit, Pages). */
const AgeNote = () => (
    <p className={styles.muted}>
        Accounts are for people 18 or older. See our{' '}
        <PolicyLink section="privacy">privacy policy</PolicyLink>.
    </p>
);

export default AgeNote;
