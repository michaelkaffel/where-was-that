import {
    DOT,
    FRIEND_SHAPE,
    HEAD,
    OWN_SHAPE,
    PIN_VIEW_BOX,
    SHOULDERS,
} from '../map/shapes';
import styles from './PicturedPin.module.css';

type Props = { color: string; friend?: boolean };

/** One of the map's pins, for a picture of a map. */
const PicturedPin = ({ color, friend = false }: Props) => (
    <svg viewBox={PIN_VIEW_BOX} aria-hidden="true" className={styles.pin}>
        <path
            d={friend ? FRIEND_SHAPE : OWN_SHAPE}
            className={styles.shape}
            style={{ fill: color }}
        />
        <g className={styles.center}>
            {friend ? (
                <>
                    <circle {...HEAD} />
                    <path d={SHOULDERS} />
                </>
            ) : (
                <circle {...DOT} />
            )}
        </g>
    </svg>
);

export default PicturedPin;
