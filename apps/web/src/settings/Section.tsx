import { type ReactNode, useId } from 'react';
import styles from './Settings.module.css';

type Props = {
    title: string;
    /** Marks the section that deletes the account. */
    danger?: boolean;
    children: ReactNode;
};

/** One card on the settings page, named by its heading for screen readers. */
const Section = ({ title, danger = false, children }: Props) => {
    const id = useId();
    return (
        <section
            aria-labelledby={id}
            className={danger ? styles.dangerSection : styles.section}
        >
            <h2 id={id} className={styles.sectionTitle}>
                {title}
            </h2>
            {children}
        </section>
    );
};

export default Section;
