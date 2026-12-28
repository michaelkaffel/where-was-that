import styles from './Star.module.css';

/** The star that marks a favorite: an outline, filled in when it is one. */
const Star = ({ filled = false }: { filled?: boolean }) => (
    <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={filled ? styles.filled : styles.star}
    >
        <path d="m12 2.5 2.9 6.2 6.7.8-5 4.6 1.4 6.7-6-3.4-6 3.4 1.4-6.7-5-4.6 6.7-.8Z" />
    </svg>
);

export default Star;
