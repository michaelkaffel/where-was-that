import type { SharedPlace } from '@wwt/shared';
import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router';
import Map from '../map/Map';
import MapCoverage from '../places/MapCoverage';
import styles from '../places/places.module.css';
import { sharedPins } from './pins';

type Props = {
    /** Every place shared with the user. */
    places: SharedPlace[];
    /** The friends whose places to pin: their ids, joined by commas. */
    friendIds: string;
};

/** Friends' places on a map. Text for the ids, so it redraws only for new ones. */
const SharedMap = ({ places, friendIds }: Props) => {
    const navigate = useNavigate();
    const open = useCallback((href: string) => void navigate(href), [navigate]);
    const pins = useMemo(() => {
        const shown = friendIds.split(',');
        return sharedPins(
            places.filter(({ owner }) => shown.includes(owner.id)),
            places,
        );
    }, [places, friendIds]);
    return (
        <div className={styles.pin}>
            <Map
                label="Map of places shared with you"
                pins={pins}
                onOpen={open}
            />
            <MapCoverage />
        </div>
    );
};

export default SharedMap;
