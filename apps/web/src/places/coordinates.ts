import { type Coordinates, coordinatesSchema } from '@wwt/shared';

const PAIR =
    /^\(?\s*(-?\d+(?:\.\d+)?)°?\s*(?:,|\s)\s*(-?\d+(?:\.\d+)?)°?\s*\)?$/;

/**
 * Reads "44.42, -121.8", as people copy it from other maps: latitude first,
 * in decimal degrees. Null when it isn't a point on Earth.
 */
export const parseCoordinates = (text: string): Coordinates | null => {
    const [, lat, lng] = PAIR.exec(text.trim()) ?? [];
    if (lat === undefined || lng === undefined) return null;
    const parsed = coordinatesSchema.safeParse({
        lat: Number(lat),
        lng: Number(lng),
    });
    return parsed.success ? parsed.data : null;
};

export const formatCoordinates = ({ lat, lng }: Coordinates) =>
    // toFixed, since a tiny number would otherwise print as 1e-7.
    [lat, lng].map((degrees) => Number(degrees.toFixed(6))).join(', ');
