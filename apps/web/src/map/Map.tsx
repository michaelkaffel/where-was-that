import { Component, lazy, type ReactNode, Suspense, useState } from 'react';
import styles from './Map.module.css';
import type { MapProps } from './MapCanvas';

const MapCanvas = lazy(() => import('./MapCanvas'));

const Unavailable = () => (
    <p className={styles.message}>The map can’t be shown on this device.</p>
);

/** Catches the map's code failing to load, as on a dropped connection. */
class LoadBoundary extends Component<
    { children: ReactNode },
    { failed: boolean }
> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        return this.state.failed ? (
            <p className={styles.message}>
                Couldn’t load the map. Reload the page to try again.
            </p>
        ) : (
            this.props.children
        );
    }
}

/** A map with pins on it (DESIGN.md, Maps). Its code loads when first shown. */
const Map = (props: MapProps) => {
    const [failed, setFailed] = useState(false);
    const [onFail] = useState(() => () => setFailed(true));
    return (
        <div className={props.fill === true ? styles.fill : styles.frame}>
            {failed ? (
                <Unavailable />
            ) : (
                <LoadBoundary>
                    <Suspense
                        fallback={
                            <p className={styles.message}>Loading the map…</p>
                        }
                    >
                        <MapCanvas {...props} onFail={onFail} />
                    </Suspense>
                </LoadBoundary>
            )}
        </div>
    );
};

export default Map;
