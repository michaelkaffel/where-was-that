import { type ReactNode, useId } from 'react';
import styles from './Pane.module.css';

type Props = {
    title: string;
    /** Stays in place while the rest scrolls, such as a filter. */
    controls?: ReactNode;
    children: ReactNode;
};

/** One of the dashboard's panes (DESIGN.md, Dashboard). */
const Pane = ({ title, controls, children }: Props) => {
    const headingId = useId();
    return (
        <section aria-labelledby={headingId} className={styles.pane}>
            <h2 id={headingId}>{title}</h2>
            {controls}
            <div className={styles.body}>{children}</div>
        </section>
    );
};

export default Pane;
