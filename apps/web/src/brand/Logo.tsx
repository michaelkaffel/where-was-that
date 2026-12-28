import { APP_NAME } from '@wwt/shared';
import { useId } from 'react';
import styles from './Logo.module.css';
import { PIN } from './shapes';

/**
 * The sunset pin beside the app's name. The peaks and the name take the
 * text's color, so it works on light and dark backgrounds alike, and its size
 * follows the font size.
 */
const Logo = () => {
    // Its own ids, since a page may hold more than one.
    const id = useId();
    return (
        <span className={styles.logo}>
            <svg
                viewBox={PIN.viewBox}
                className={styles.pin}
                aria-hidden="true"
                focusable="false"
            >
                <clipPath id={`${id}-pin`}>
                    <path d={PIN.outline} />
                </clipPath>
                <mask id={`${id}-gap`} maskUnits="userSpaceOnUse">
                    <rect width="100" height="120" fill="white" />
                    <path
                        d={PIN.peaks}
                        fill="none"
                        stroke="black"
                        strokeWidth={PIN.gap}
                        strokeLinejoin="round"
                    />
                </mask>
                <g clipPath={`url(#${id}-pin)`}>
                    <g mask={`url(#${id}-gap)`}>
                        <rect width="100" height="120" className={styles.sky} />
                        <path d={PIN.peaks} fill="currentColor" />
                    </g>
                </g>
            </svg>
            {APP_NAME}
        </span>
    );
};

export default Logo;
