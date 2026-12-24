import {
    PHOTO_MAX_BYTES,
    PHOTO_PIXELS,
    type PhotoSize,
    type PhotoType,
} from '@wwt/shared';

// Makes a photo's two sizes in the browser (DESIGN.md, Image optimization).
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

const draw = async (
    image: HTMLImageElement,
    size: PhotoSize,
): Promise<Blob> => {
    const { width, height } = fitWithin(
        { width: image.naturalWidth, height: image.naturalHeight },
        PHOTO_PIXELS[size],
    );
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (context === null) throw new Error('No canvas');
    context.imageSmoothingQuality = 'high';
    // JPEG has no transparency, and would show it as black.
    context.fillStyle = 'white';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    for (const quality of QUALITIES) {
        let blob = await encode(canvas, 'image/webp', quality);
        // Safari can't make WebP, and answers with a PNG instead. The API
        // converts the JPEG.
        if (blob?.type !== 'image/webp') {
            blob = await encode(canvas, 'image/jpeg', quality);
        }
        if (blob !== null && blob.size <= PHOTO_MAX_BYTES[size]) return blob;
    }
    throw new Error('The photo stayed too large');
};

/**
 * Both sizes of the photo in `file`, upright. Rejects when this browser can't
 * read it. Decoded by an `<img>`, which applies the camera's rotation and, on
 * iPhones, copes with larger photos than `createImageBitmap`.
 */
export const compressPhoto = async (file: Blob): Promise<Photo> => {
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        return {
            display: await draw(image, 'display'),
            thumbnail: await draw(image, 'thumbnail'),
        };
    } finally {
        URL.revokeObjectURL(url);
    }
};
