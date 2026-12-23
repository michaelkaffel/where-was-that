import type { Coordinates } from '@wwt/shared';
import { useMemo, useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import Map from '../map/Map';
import { formatCoordinates, parseCoordinates } from './coordinates';
import MapCoverage from './MapCoverage';
import styles from './places.module.css';

type Props = {
    /** The pin as text, "lat, lng": the one value behind every way to set it. */
    value: string;
    error?: string;
    onChange: (value: string) => void;
};

const LOCATE_OPTIONS = { enableHighAccuracy: true, timeout: 15_000 };

const locateMessage = ({ code }: { code: number }) =>
    // PERMISSION_DENIED
    code === 1
        ? 'Location is turned off for this site. Allow it in your browser’s settings, or tap the map.'
        : 'Couldn’t find your location. Try again, or tap the map.';

/**
 * Where a place is: tapped on the map, taken from the device, or typed. Typing
 * is also the way in for keyboards, screen readers and devices with no WebGL.
 */
const PinField = ({ value, error, onChange }: Props) => {
    // Typed text moves the map once it's finished, not at each digit.
    const [shown, setShown] = useState(value);
    const [locating, setLocating] = useState(false);
    const [locateError, setLocateError] = useState<string | null>(null);

    const pins = useMemo(() => {
        const point = parseCoordinates(shown);
        return point === null ? [] : [{ ...point, id: 'pin', label: 'Pin' }];
    }, [shown]);

    const place = (point: Coordinates) => {
        const text = formatCoordinates(point);
        setLocateError(null);
        setShown(text);
        onChange(text);
    };

    const locate = () => {
        setLocateError(null);
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
                setLocating(false);
                place({ lat: coords.latitude, lng: coords.longitude });
            },
            (failure) => {
                setLocating(false);
                setLocateError(locateMessage(failure));
            },
            LOCATE_OPTIONS,
        );
    };

    return (
        <div className={styles.pin}>
            <TextField
                label="Pin"
                hint="Tap the map, use your location, or paste coordinates such as 44.42, -121.8."
                autoComplete="off"
                spellCheck={false}
                required
                value={value}
                error={error}
                onChange={(event) => onChange(event.target.value)}
                onBlur={() => setShown(value)}
            />
            <div className={styles.actions}>
                <Button
                    variant="secondary"
                    inline
                    busy={locating}
                    busyText="Finding you…"
                    onClick={locate}
                >
                    Use my location
                </Button>
            </div>
            {locateError !== null && <Alert tone="error">{locateError}</Alert>}
            <Map label="Map to drop a pin on" pins={pins} onPick={place} />
            <MapCoverage />
        </div>
    );
};

export default PinField;
