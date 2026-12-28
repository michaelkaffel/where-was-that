import type { Place } from '@wwt/shared';
import { type ReactNode, useId } from 'react';
import { usePageTitle } from '../components/usePageTitle';
import PanelLayout from '../layout/PanelLayout';
import type { Pin } from '../map/MapCanvas';
import { formatCoordinates, googleMapsUrl } from './coordinates';
import styles from './PlaceLayout.module.css';
import PlaceStage from './PlaceStage';
import VisitedOn from './VisitedOn';

type Props = {
    place: Pick<
        Place,
        'title' | 'description' | 'lat' | 'lng' | 'visitedOn'
    > & { addressText?: string | null };
    /** Where its photo is served, or null without one. */
    photo: string | null;
    pin: Pin;
    /** Whose it is, for a friend's. */
    owner?: ReactNode;
    /** Its category, once that's known. */
    category?: ReactNode;
    /** What can be done with it, such as starring it. */
    actions: ReactNode;
    /** Its sections, such as the notes. */
    children: ReactNode;
    /** Deleting or removing it: last, out of the way. */
    end: ReactNode;
};

/**
 * A place's page, the user's own or a friend's (DESIGN.md, Brand kit): its
 * photo or map fills the screen, with everything else in the panel.
 */
const PlaceLayout = ({
    place,
    photo,
    pin,
    owner,
    category,
    actions,
    children,
    end,
}: Props) => {
    const { title, description, addressText = null } = place;
    const locationId = useId();
    usePageTitle(title);
    return (
        <PanelLayout
            back={{ to: '/', text: 'All places' }}
            stage={<PlaceStage title={title} photo={photo} pin={pin} />}
        >
            <div className={styles.content}>
                <div className={styles.about}>
                    <h1 className={styles.title}>{title}</h1>
                    {owner}
                    <p className={styles.muted}>
                        {category !== undefined && <>{category}, </>}
                        <VisitedOn
                            day={place.visitedOn}
                            midSentence={category !== undefined}
                        />
                    </p>
                    {description !== '' && (
                        <p className={styles.description}>{description}</p>
                    )}
                    <div className={styles.actions}>{actions}</div>
                </div>
                {children}
                <section aria-labelledby={locationId}>
                    <h2 id={locationId}>Location</h2>
                    {addressText !== null && (
                        <p className={styles.address}>{addressText}</p>
                    )}
                    <p className={styles.muted}>{formatCoordinates(place)}</p>
                    <p>
                        <a
                            href={googleMapsUrl(place)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.maps}
                        >
                            Open in Google Maps
                        </a>
                    </p>
                </section>
                <div className={styles.end}>{end}</div>
            </div>
        </PanelLayout>
    );
};

export default PlaceLayout;
