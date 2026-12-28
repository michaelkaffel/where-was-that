import { type ReactNode, useId, useState } from 'react';
import { isPaneClosed, rememberPane } from './closed-panes';
import styles from './Pane.module.css';

type Props = {
    title: string;
    /** Stays in place while the rest scrolls, such as a filter. */
    controls?: ReactNode;
    children: ReactNode;
};

/**
 * One of the dashboard's panes (DESIGN.md, Dashboard). Where they stack, as on
 * a phone, each opens and closes; side by side, the styles keep them open.
 */
const Pane = ({ title, controls, children }: Props) => {
    const headingId = useId();
    const contentId = useId();
    const [closed, setClosed] = useState(() => isPaneClosed(title));

    const toggle = () => {
        rememberPane(title, !closed);
        setClosed(!closed);
    };

    return (
        <section
            aria-labelledby={headingId}
            className={closed ? styles.closed : styles.pane}
        >
            <div className={styles.header}>
                <h2 id={headingId}>{title}</h2>
                <button
                    type="button"
                    aria-label={`${title} section`}
                    aria-expanded={!closed}
                    aria-controls={contentId}
                    onClick={toggle}
                    className={styles.toggle}
                >
                    <svg
                        viewBox="0 0 24 24"
                        width="24"
                        height="24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="m6 9 6 6 6-6" />
                    </svg>
                </button>
            </div>
            <div id={contentId} className={styles.content}>
                {controls}
                <div className={styles.body}>{children}</div>
            </div>
        </section>
    );
};

export default Pane;
