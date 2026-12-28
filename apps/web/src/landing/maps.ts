// The landing page's maps are pictures, so a first visit doesn't wait for the
// map's code and tiles. scripts/landing-maps.ts makes them from the app's own
// basemap: run it after changing these or the map's colors. Keep this file
// free of imports, since Node runs it too.

type Point = { lat: number; lng: number };
export type MapPicture = {
    center: Point;
    zoom: number;
    width: number;
    height: number;
};

export const NORTH_AMERICA: MapPicture = {
    center: { lat: 39.2, lng: -97.5 },
    zoom: 4.05,
    width: 1800,
    height: 1125,
};

export const PORT_ANGELES: MapPicture = {
    center: { lat: 48.1181, lng: -123.4307 },
    zoom: 10,
    width: 1600,
    height: 1000,
};

/** Where a point is on a Web Mercator map of the world, from 0 to 1. */
const mercator = ({ lat, lng }: Point) => ({
    x: lng / 360 + 0.5,
    y: 0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI),
});

/** Where a point is on a picture, as fractions of its width and height. */
export const pointOn = (
    { center, zoom, width, height }: MapPicture,
    point: Point,
) => {
    // MapLibre's world is 512 pixels wide at zoom 0.
    const world = 512 * 2 ** zoom;
    const [middle, there] = [mercator(center), mercator(point)];
    return {
        x: 0.5 + ((there.x - middle.x) * world) / width,
        y: 0.5 + ((there.y - middle.y) * world) / height,
    };
};
