import {
    AVATAR_MAX_BYTES,
    AVATAR_PIXELS,
    PHOTO_MAX_BYTES,
    PHOTO_PIXELS,
    type PhotoSize,
    type PhotoType,
} from '@wwt/shared';

// Makes photos and avatars small in the browser (DESIGN.md, Image optimization).
// Redrawing it leaves its metadata behind, the camera's GPS included.

export type Photo = Record<PhotoSize, Blob>;

/** The size that fits within `longest` on its longer side, never enlarged. */
export const fitWithin = (
    { width, height }: { width: number; height: number },
    longest: number,
) => {
    const scale = Math.min(1, longest / Math.max(width, height));
    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
    };
};

const encode = (canvas: HTMLCanvasElement, type: PhotoType, quality: number) =>
    new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, type, quality);
    });

/** Tried in turn until the file is small enough. */
const QUALITIES = [0.8, 0.65, 0.5, 0.35];

/** The part of the photo to keep, and the size to draw it at. */
type Frame = {
    x: number;
    y: number;
    fromWidth: number;
    fromHeight: number;
    width: number;
    height: number;
};

const draw = async (
    image: HTMLImageElement,
    { x, y, fromWidth, fromHeight, width, height }: Frame,
    maxBytes: number,
): Promise<Blob> => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (context === null) throw new Error('No canvas');
    context.imageSmoothingQuality = 'high';
    // JPEG has no transparency, and would show it as black.
    context.fillStyle = 'white';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, x, y, fromWidth, fromHeight, 0, 0, width, height);

    for (const quality of QUALITIES) {
        let blob = await encode(canvas, 'image/webp', quality);
        // Safari can't make WebP, and answers with a PNG instead. The API
        // converts the JPEG.
        if (blob?.type !== 'image/webp') {
            blob = await encode(canvas, 'image/jpeg', quality);
        }
        if (blob !== null && blob.size <= maxBytes) return blob;
    }
    throw new Error('The photo stayed too large');
};

/** The whole photo, within `longest`. */
const whole = (image: HTMLImageElement, longest: number): Frame => {
    const { naturalWidth: fromWidth, naturalHeight: fromHeight } = image;
    return {
        x: 0,
        y: 0,
        fromWidth,
        fromHeight,
        ...fitWithin({ width: fromWidth, height: fromHeight }, longest),
    };
};

/** The largest square in the middle, at most `longest` a side. */
export const centerSquare = (
    { width, height }: { width: number; height: number },
    longest: number,
): Frame => {
    const side = Math.min(width, height);
    const size = Math.min(side, longest);
    return {
        x: Math.floor((width - side) / 2),
        y: Math.floor((height - side) / 2),
        fromWidth: side,
        fromHeight: side,
        width: size,
        height: size,
    };
};

/**
 * Opens the photo in `file`, upright, for `work`. Rejects when this browser
 * can't read it. Decoded by an `<img>`, which applies the camera's rotation
 * and, on iPhones, copes with larger photos than `createImageBitmap`.
 */
const withImage = async <Result>(
    file: Blob,
    work: (image: HTMLImageElement) => Promise<Result>,
): Promise<Result> => {
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        return await work(image);
    } finally {
        URL.revokeObjectURL(url);
    }
};

/** Both sizes of a place's photo. */
export const compressPhoto = (file: Blob): Promise<Photo> => {
    const make = (image: HTMLImageElement, size: PhotoSize) =>
        draw(image, whole(image, PHOTO_PIXELS[size]), PHOTO_MAX_BYTES[size]);
    return withImage(file, async (image) => ({
        display: await make(image, 'display'),
        thumbnail: await make(image, 'thumbnail'),
    }));
};

/** A profile photo: the middle of the picture, square. */
export const compressAvatar = (file: Blob): Promise<Blob> =>
    withImage(file, (image) =>
        draw(
            image,
            centerSquare(
                { width: image.naturalWidth, height: image.naturalHeight },
                AVATAR_PIXELS,
            ),
            AVATAR_MAX_BYTES,
        ),
    );
