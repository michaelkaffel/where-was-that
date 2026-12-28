import { layers } from '@protomaps/basemaps';
import { BASEMAP_BUILD, BASEMAP_MAX_ZOOM } from '@wwt/shared';
import type {
    DataDrivenPropertyValueSpecification,
    StyleSpecification,
} from 'maplibre-gl';
import { type ColorScheme, mapColors } from './colors';

const SOURCE = 'basemap';

/** OpenStreetMap's license requires its credit on every map. */
const ATTRIBUTION =
    '<a href="https://protomaps.com">Protomaps</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/**
 * Trails and paths, which the library draws hair-thin until close up: here
 * they're what people come to see.
 */
export const TRAIL_LAYERS = ['roads_other', 'roads_bridges_other'];
export const TRAIL_WIDTH: DataDrivenPropertyValueSpecification<number> = [
    'interpolate',
    ['exponential', 1.6],
    ['zoom'],
    12,
    0.8,
    14,
    1.6,
    20,
    12,
];

const basemapLayers = (scheme: ColorScheme) =>
    layers(SOURCE, mapColors(scheme), { lang: 'en' }).map((layer) =>
        layer.type === 'line' && TRAIL_LAYERS.includes(layer.id)
            ? { ...layer, paint: { ...layer.paint, 'line-width': TRAIL_WIDTH } }
            : layer,
    );

/**
 * The basemap's style (DESIGN.md, Maps). Everything comes from our own
 * origin. There's no `glyphs` address, so labels are drawn with the device's
 * fonts and no font files are downloaded.
 */
export const mapStyle = (scheme: ColorScheme): StyleSpecification => {
    // MapLibre needs full addresses, since its worker makes the requests.
    const { origin } = window.location;
    return {
        version: 8,
        sprite: `${origin}/map/sprites/${scheme}`,
        sources: {
            [SOURCE]: {
                type: 'vector',
                tiles: [`${origin}/api/map/${BASEMAP_BUILD}/{z}/{x}/{y}`],
                maxzoom: BASEMAP_MAX_ZOOM,
                attribution: ATTRIBUTION,
            },
        },
        layers: basemapLayers(scheme),
    };
};
