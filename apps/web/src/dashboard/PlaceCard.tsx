import { type RefObject, useEffect, useId, useRef } from 'react';
import { Link } from 'react-router';
import VisitedOn from '../places/VisitedOn';
import styles from './PlaceCard.module.css';
import type { ShownPlace } from './usePlacesShown';

type Props = {
    place: ShownPlace;
    /** What it was picked from, or nothing when it came with the address. */
    opener: RefObject<HTMLElement | null>;
    onClose: () => void;
    ref: RefObject<HTMLElement | null>;
};

/** The place picked on the map or in the list, with the way to its page. */
const PlaceCard = ({ place, opener, onClose, ref }: Props) => {
    const headingId = useId();
    const link = useRef<HTMLAnchorElement>(null);
    const photo = place.photo('display');

    // The keyboard goes with the choice, and Escape takes it back.
    useEffect(() => {
        if (opener.current !== null) {
            link.current?.focus({ preventScroll: true });
        }
    }, [place.id, opener]);

    return (
        <section
            ref={ref}
            aria-labelledby={headingId}
            onKeyDown={(event) => {
                if (event.key === 'Escape') onClose();
            }}
            className={styles.card}
        >
            {photo !== null && (
                // Its name is right beside it.
                <img key={photo} src={photo} alt="" className={styles.photo} />
            )}
            <div className={styles.text}>
                <h2 id={headingId} className={styles.title}>
                    {place.title}
                </h2>
                <p className={styles.detail}>
                    {place.detail !== undefined && <>{place.detail}. </>}
                    <VisitedOn day={place.visitedOn} />
                </p>
                <Link ref={link} to={place.href} className={styles.link}>
                    View place
                </Link>
            </div>
            <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className={styles.close}
            >
                <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    aria-hidden="true"
                >
                    <path d="m6 6 12 12M18 6 6 18" />
                </svg>
            </button>
        </section>
    );
};

export default PlaceCard;
