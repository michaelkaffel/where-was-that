import {
    newId,
    type PhotoSize,
    photoSizeSchema,
    type PhotoType,
} from '@wwt/shared';

// Photos in R2 (DESIGN.md, Image optimization). A place's image_key is a
// prefix, `photos/<owner>/<id>`, and each size is an object under it. A new
// photo always gets a new key, so what a key holds never changes.

export type PhotoFile = { bytes: ArrayBuffer; type: PhotoType };

const folder = (ownerId: string) => `photos/${ownerId}/`;

const objectKey = (imageKey: string, size: PhotoSize) => `${imageKey}/${size}`;

/** The type a file's first bytes say it is, whatever its sender claims. */
export const sniffType = (bytes: ArrayBuffer): PhotoType | null => {
    const head = new Uint8Array(bytes.slice(0, 12));
    if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
        return 'image/jpeg';
    }
    const text = String.fromCharCode(...head);
    return text.startsWith('RIFF') && text.endsWith('WEBP')
        ? 'image/webp'
        : null;
};

/** Stores both sizes under a new key, and returns it. */
export const storePhoto = async (
    bucket: R2Bucket,
    ownerId: string,
    files: Record<PhotoSize, PhotoFile>,
): Promise<string> => {
    const imageKey = `${folder(ownerId)}${newId()}`;
    await Promise.all(
        photoSizeSchema.options.map((size) =>
            bucket.put(objectKey(imageKey, size), files[size].bytes, {
                httpMetadata: { contentType: files[size].type },
            }),
        ),
    );
    return imageKey;
};

export const readPhoto = (
    bucket: R2Bucket,
    imageKey: string,
    size: PhotoSize,
) => bucket.get(objectKey(imageKey, size));

/**
 * Deletes a photo its owner uploaded. Any other key is left alone: sample
 * photos are shared by many places (DESIGN.md, Demo mode).
 */
export const deletePhoto = async (
    bucket: R2Bucket,
    ownerId: string,
    imageKey: string | null,
): Promise<void> => {
    if (imageKey === null || !imageKey.startsWith(folder(ownerId))) return;
    await bucket.delete(
        photoSizeSchema.options.map((size) => objectKey(imageKey, size)),
    );
};

/** Deletes everything a user uploaded, once their account is gone. */
export const deleteUserPhotos = async (
    bucket: R2Bucket,
    userId: string,
): Promise<void> => {
    for (;;) {
        // At most 1,000 at a time, the most one delete takes.
        const page = await bucket.list({ prefix: folder(userId) });
        if (page.objects.length > 0) {
            await bucket.delete(page.objects.map(({ key }) => key));
        }
        if (!page.truncated) return;
    }
};
