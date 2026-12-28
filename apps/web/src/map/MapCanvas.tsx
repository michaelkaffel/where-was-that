import type { Coordinates } from '@wwt/shared';
import {
    LngLatBounds,
    Map as MapLibreMap,
    type MapMouseEvent,
    Marker,
    NavigationControl,
    type Offset,
    Popup,
    setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import type { ColorScheme } from './colors';
import styles from './Map.module.css';
import { mapStyle } from './style';

// MapLibre itself, in its own chunk: loaded by Map.tsx only when a page
// shows a map, since it's larger than the rest of the app.

// Its worker as a file of ours, which the Content-Security-Policy allows; it
// would otherwise look for one beside its own module.
setWorkerUrl(workerUrl);

export type Pin = Coordinates & {
    id: string;
    label: string;
    /** Any CSS color; the accent color without one. */
    color?: string;
    /** A friend's place looks different from the user's own. */
    shape?: 'friend';
    /** What clicking the pin shows: a name, and a link to more. */
    card?: { title: string; detail?: string; href: string };
};

export type MapProps = {
    /** What the map shows, for screen readers. */
    label: string;
    pins: Pin[];
    /** Makes the map a picker: called with each point clicked or tapped. */
    onPick?: (point: Coordinates) => void;
    /** Follows a card's link within the app. */
    onOpen?: (href: string) => void;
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

const pointsOf = (points: Coordinates[]) =>
    points.map(({ lat, lng }) => `${lat},${lng}`).join(' ');

/** Around a pin whose point is its bottom center, from any side. */
const CARD_OFFSET: Offset = {
    center: [0, 0],
    top: [0, 4],
    'top-left': [0, 4],
    'top-right': [0, 4],
    bottom: [0, -40],
    'bottom-left': [0, -40],
    'bottom-right': [0, -40],
    left: [16, -24],
    right: [-16, -24],
};

/** The card a pin opens, one at a time: a click elsewhere closes it. */
const cardPopup = (
    { title, detail, href }: NonNullable<Pin['card']>,
    pin: HTMLElement,
    onOpen?: (href: string) => void,
) => {
    const content = document.createElement('div');
    content.className = styles.card ?? '';
    const name = document.createElement('strong');
    name.textContent = title;
    content.append(name);
    if (detail !== undefined) {
        const line = document.createElement('span');
        line.textContent = detail;
        content.append(line);
    }
    const link = document.createElement('a');
    link.href = href;
    link.textContent = 'View place';
    link.addEventListener('click', (event) => {
        // A new tab or window is the browser's to open.
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        if (onOpen === undefined) return;
        event.preventDefault();
        onOpen(href);
    });
    content.append(link);

    const popup = new Popup({
        className: styles.popup,
        offset: CARD_OFFSET,
        maxWidth: '16rem',
    }).setDOMContent(content);
    popup.on('open', () => {
        popup.getElement()?.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape') return;
            popup.remove();
            pin.focus();
        });
    });
    return popup;
};

/** A teardrop, and for friends' places a square with a point. */
const OWN_SHAPE =
    'M12 0C5.4 0 0 5.4 0 12c0 9 12 24 12 24s12-15 12-24C24 5.4 18.6 0 12 0z';
const FRIEND_SHAPE =
    'M4 0h16a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4h-3l-5 12-5-12H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z';

/** A pin whose tip is its bottom center; a button when it opens a card. */
const pinElement = ({
    label,
    card,
    color = 'var(--color-accent)',
    shape: kind,
}: Pin) => {
    const element = document.createElement('div');
    element.className = styles.pin ?? '';
    element.setAttribute('role', card === undefined ? 'img' : 'button');
    element.setAttribute('aria-label', label);
    element.title = label;
    const add = (parent: Element, name: string, attributes: object) => {
        const child = document.createElementNS(
            'http://www.w3.org/2000/svg',
            name,
        );
        for (const [key, value] of Object.entries(attributes)) {
            child.setAttribute(key, String(value));
        }
        parent.append(child);
        return child;
    };
    const svg = add(element, 'svg', { viewBox: '-1 -1 26 38' });
    const shape = add(svg, 'path', {
        class: styles.pinShape,
        d: kind === 'friend' ? FRIEND_SHAPE : OWN_SHAPE,
    }) as SVGPathElement;
    // Set from code, which the Content-Security-Policy allows.
    shape.style.fill = color;
    if (kind === 'friend') {
        // A person: head and shoulders.
        add(svg, 'circle', { class: styles.pinCenter, cx: 12, cy: 8, r: 3.5 });
        add(svg, 'path', {
            class: styles.pinCenter,
            d: 'M5.5 19c0-4 2.9-6 6.5-6s6.5 2 6.5 6z',
        });
    } else {
        add(svg, 'circle', { class: styles.pinCenter, cx: 12, cy: 12, r: 4 });
    }
    return element;
};

const MapCanvas = ({
    label,
    pins,
    onPick,
    onOpen,
    onFail,
}: MapProps & { onFail: () => void }) => {
    const container = useRef<HTMLDivElement>(null);
    const [map, setMap] = useState<MapLibreMap | null>(null);
    /** The points the map was last moved to show, or that were tapped on it. */
    const shown = useRef('');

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
        shown.current = '';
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
            // Already in view: moving the map would pull the pin out from
            // under the finger.
            shown.current = pointsOf([point]);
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
            const element = pinElement(pin);
            const marker = new Marker({ element, anchor: 'bottom' })
                .setLngLat([pin.lng, pin.lat])
                .addTo(map);
            if (pin.card !== undefined) {
                marker.setPopup(cardPopup(pin.card, element, onOpen));
            }
            return marker;
        });
        // Only for new points: a renamed or recolored pin leaves the map
        // where the person moved it.
        const points = pointsOf(pins);
        if (points !== shown.current) {
            shown.current = points;
            map.fitBounds(bounds, {
                padding: 48,
                maxZoom: PIN_ZOOM,
                animate: false,
            });
        }
        return () => {
            for (const marker of markers) marker.remove();
        };
    }, [map, pins, onOpen]);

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
