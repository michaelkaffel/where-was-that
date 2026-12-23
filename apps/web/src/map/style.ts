import { layers, namedFlavor } from '@protomaps/basemaps';
import { BASEMAP_BUILD, BASEMAP_MAX_ZOOM } from '@wwt/shared';
import type { StyleSpecification } from 'maplibre-gl';

export type ColorScheme = 'light' | 'dark';

const SOURCE = 'basemap';

/** OpenStreetMap's license requires its credit on every map. */
const ATTRIBUTION =
    '<a href="https://protomaps.com">Protomaps</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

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
        layers: layers(SOURCE, namedFlavor(scheme), { lang: 'en' }),
    };
};
