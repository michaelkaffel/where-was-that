import * as z from 'zod';

// A place's photo (DESIGN.md, Image optimization): one each, made into two
// sizes by the browser and stored on R2 through the API.

export const photoSizeSchema = z.enum(['display', 'thumbnail']);

export type PhotoSize = z.infer<typeof photoSizeSchema>;

/** The longest side of each size, in pixels. */
export const PHOTO_PIXELS = {
    display: 1600,
    thumbnail: 400,
} as const satisfies Record<PhotoSize, number>;

/** The largest file the API takes for each. The browser compresses to fit. */
export const PHOTO_MAX_BYTES = {
    display: 1500 * 1024,
    thumbnail: 150 * 1024,
} as const satisfies Record<PhotoSize, number>;

/** Never SVG, which can carry scripts. */
export const photoTypeSchema = z.enum(['image/webp', 'image/jpeg']);

export type PhotoType = z.infer<typeof photoTypeSchema>;
