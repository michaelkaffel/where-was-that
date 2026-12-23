import type { Coordinates } from '@wwt/shared';
import {
    LngLatBounds,
    Map as MapLibreMap,
    type MapMouseEvent,
    Marker,
    NavigationControl,
    setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import styles from './Map.module.css';
import { type ColorScheme, mapStyle } from './style';

// MapLibre itself, in its own chunk: loaded by Map.tsx only when a page
// shows a map, since it's larger than the rest of the app.

// Its worker as a file of ours, which the Content-Security-Policy allows; it
// would otherwise look for one beside its own module.
setWorkerUrl(workerUrl);

export type Pin = Coordinates & { id: string; label: string };

export type MapProps = {
    /** What the map shows, for screen readers. */
    label: string;
    pins: Pin[];
    /** Makes the map a picker: called with each point clicked or tapped. */
    onPick?: (point: Coordinates) => void;
};

const DARK = '(prefers-color-scheme: dark)';
const currentScheme = (): ColorScheme =>
    window.matchMedia(DARK).matches ? 'dark' : 'light';

/** Where a map with no pins starts: the area the basemap covers. */
const START = { center: [-98, 40], zoom: 2 } as const;

/** Close enough to a single pin to see the roads and trails around it. */
const PIN_ZOOM = 12;

/** Six decimals is about 10 cm, finer than any phone's GPS. */
const rounded = (degrees: number) => Number(degrees.toFixed(6));

const MapCanvas = ({
    label,
    pins,
    onPick,
    onFail,
}: MapProps & { onFail: () => void }) => {
    const container = useRef<HTMLDivElement>(null);
    const [map, setMap] = useState<MapLibreMap | null>(null);
    const lastPick = useRef<Coordinates | null>(null);

    useEffect(() => {
        if (container.current === null) return;
        let created: MapLibreMap;
        try {
            created = new MapLibreMap({
                container: container.current,
                style: mapStyle(currentScheme()),
                center: [...START.center],
                zoom: START.zoom,
                // Scrolling the page past the map doesn't zoom it, and one
                // finger scrolls the page: two move the map.
                cooperativeGestures: true,
                attributionControl: { compact: true },
            });
        } catch {
            // No WebGL: an old device, or it's turned off.
            onFail();
            return;
        }
        created.addControl(new NavigationControl({ showCompass: false }));
        setMap(created);

        const media = window.matchMedia(DARK);
        const restyle = () => created.setStyle(mapStyle(currentScheme()));
        media.addEventListener('change', restyle);
        return () => {
            media.removeEventListener('change', restyle);
            created.remove();
            setMap(null);
        };
    }, [onFail]);

    useEffect(() => {
        if (map === null || onPick === undefined) return;
        const pick = ({ lngLat }: MapMouseEvent) => {
            // Wrapped: a map panned past the date line counts on beyond 180.
            const { lat, lng } = lngLat.wrap();
            const point = { lat: rounded(lat), lng: rounded(lng) };
            lastPick.current = point;
            onPick(point);
        };
        map.on('click', pick);
        map.getCanvas().style.cursor = 'crosshair';
        return () => {
            map.off('click', pick);
            map.getCanvas().style.cursor = '';
        };
    }, [map, onPick]);

    useEffect(() => {
        if (map === null || pins.length === 0) return;
        const bounds = new LngLatBounds();
        const markers = pins.map((pin) => {
            bounds.extend([pin.lng, pin.lat]);
            const marker = new Marker({ className: styles.pin })
                .setLngLat([pin.lng, pin.lat])
                .addTo(map);
            const element = marker.getElement();
            element.setAttribute('role', 'img');
            element.setAttribute('aria-label', pin.label);
            element.title = pin.label;
            return marker;
        });
        // A pin just dropped by hand is already in view: moving the map
        // would pull it out from under the finger.
        const [only] = pins;
        const dropped =
            pins.length === 1 &&
            only?.lat === lastPick.current?.lat &&
            only?.lng === lastPick.current?.lng;
        if (!dropped) {
            map.fitBounds(bounds, {
                padding: 48,
                maxZoom: PIN_ZOOM,
                animate: false,
            });
        }
        return () => {
            for (const marker of markers) marker.remove();
        };
    }, [map, pins]);

    return (
        <div
            ref={container}
            role="region"
            aria-label={label}
            className={styles.canvas}
        />
    );
};

export default MapCanvas;
