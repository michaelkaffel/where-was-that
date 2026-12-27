import {
    newId,
    type PhotoSize,
    photoSizeSchema,
    type PhotoType,
} from '@wwt/shared';

// Photos in R2 (DESIGN.md, Image optimization). A place's image_key is a
// prefix, `photos/<owner>/<id>`, and each size is an object under it. A new
// photo always gets a new key, so what a key holds never changes. A user's
// avatar_key is the key of its one object, `photos/<owner>/avatar-<id>`.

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
 * Copies a photo to a new one of `ownerId`'s, so it outlives the original.
 * Null if its files are gone.
 */
export const copyPhoto = async (
    bucket: R2Bucket,
    ownerId: string,
    imageKey: string,
): Promise<string | null> => {
    const read = async (size: PhotoSize): Promise<PhotoFile | null> => {
        const object = await readPhoto(bucket, imageKey, size);
        if (object === null) return null;
        const bytes = await object.arrayBuffer();
        const type = sniffType(bytes);
        return type === null ? null : { bytes, type };
    };
    const [display, thumbnail] = await Promise.all([
        read('display'),
        read('thumbnail'),
    ]);
    if (display === null || thumbnail === null) return null;
    return storePhoto(bucket, ownerId, { display, thumbnail });
};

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

export const storeAvatar = async (
    bucket: R2Bucket,
    ownerId: string,
    { bytes, type }: PhotoFile,
): Promise<string> => {
    const avatarKey = `${folder(ownerId)}avatar-${newId()}`;
    await bucket.put(avatarKey, bytes, { httpMetadata: { contentType: type } });
    return avatarKey;
};

/** An avatar as a data URL, for someone who can't load it by its address. */
export const avatarDataUrl = async (
    bucket: R2Bucket,
    avatarKey: string | null,
): Promise<string | null> => {
    const object = avatarKey === null ? null : await bucket.get(avatarKey);
    if (object === null) return null;
    const bytes = new Uint8Array(await object.arrayBuffer());
    const type = sniffType(bytes.buffer);
    if (type === null) return null;
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return `data:${type};base64,${btoa(binary)}`;
};

/** Deletes an avatar its owner uploaded; any other key is left alone. */
export const deleteAvatar = async (
    bucket: R2Bucket,
    ownerId: string,
    avatarKey: string | null,
): Promise<void> => {
    if (avatarKey === null || !avatarKey.startsWith(folder(ownerId))) return;
    await bucket.delete(avatarKey);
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
