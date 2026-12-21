import styles from './Divider.module.css';

/** The "or" between Google and the email form. */
const Divider = () => (
    <div className={styles.divider} role="separator">
        or
    </div>
);

export default Divider;
