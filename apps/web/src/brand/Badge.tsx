import { useId } from 'react';
import styles from './Badge.module.css';
import { BADGE } from './shapes';

/** The round badge, for one large spot on a page (docs/brand/README.md). */
const Badge = () => {
    const id = useId();
    return (
        <svg
            viewBox={BADGE.viewBox}
            className={styles.badge}
            aria-hidden="true"
            focusable="false"
        >
            <clipPath id={`${id}-scene`}>
                <circle {...BADGE.scene} />
            </clipPath>
            {/* The ring and the land, with the sky and the river cut out. */}
            <mask
                id={`${id}-land`}
                maskUnits="userSpaceOnUse"
                x="0"
                y="0"
                width="120"
                height="120"
            >
                <rect width="120" height="120" fill="white" />
                <g clipPath={`url(#${id}-scene)`}>
                    <path d={BADGE.sky} />
                    <path d={BADGE.river} />
                </g>
            </mask>
            {/* The sun reaches just under the peaks, so no seam shows. */}
            <mask
                id={`${id}-sky`}
                maskUnits="userSpaceOnUse"
                x="0"
                y="0"
                width="120"
                height="120"
            >
                <path
                    d={BADGE.sky}
                    fill="white"
                    stroke="white"
                    strokeWidth="2"
                />
            </mask>
            <g clipPath={`url(#${id}-scene)`}>
                <circle
                    {...BADGE.sun}
                    className={styles.sun}
                    mask={`url(#${id}-sky)`}
                />
            </g>
            <circle
                {...BADGE.ring}
                fill="currentColor"
                mask={`url(#${id}-land)`}
            />
        </svg>
    );
};

export default Badge;
