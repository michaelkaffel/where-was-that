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
// Keys under `seed/` are the app's own pictures, such as the welcome friend's:
// WebP files in apps/web/public, deployed with it rather than kept in R2.

export type PhotoFile = { bytes: ArrayBuffer; type: PhotoType };

/** What reading an image needs. */
type ImageStores = Pick<Env, 'PHOTOS' | 'ASSETS'>;

export type StoredImage = {
    body: ReadableStream | ArrayBuffer;
    size: number;
    type: string;
};

const SEED = 'seed/';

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

/** Reads one image, or null if it's gone. An avatar's key is all of it. */
export const readStored = async (
    { PHOTOS, ASSETS }: ImageStores,
    key: string,
): Promise<StoredImage | null> => {
    if (key.startsWith(SEED)) {
        // The host is ignored; only the path picks the file.
        const res = await ASSETS.fetch(`https://assets.local/${key}.webp`);
        const type = res.headers.get('content-type') ?? '';
        // A missing file gets the app's page instead, with a 200.
        if (!res.ok || !type.startsWith('image/')) return null;
        const body = await res.arrayBuffer();
        return { body, size: body.byteLength, type };
    }
    const object = await PHOTOS.get(key);
    return object === null
        ? null
        : {
              body: object.body,
              size: object.size,
              type:
                  object.httpMetadata?.contentType ??
                  'application/octet-stream',
          };
};

export const readPhoto = (
    stores: ImageStores,
    imageKey: string,
    size: PhotoSize,
) => readStored(stores, objectKey(imageKey, size));

/**
 * Copies a photo to a new one of `ownerId`'s, so it outlives the original.
 * Null if its files are gone.
 */
export const copyPhoto = async (
    stores: ImageStores,
    ownerId: string,
    imageKey: string,
): Promise<string | null> => {
    const read = async (size: PhotoSize): Promise<PhotoFile | null> => {
        const image = await readPhoto(stores, imageKey, size);
        if (image === null) return null;
        const bytes = await new Response(image.body).arrayBuffer();
        const type = sniffType(bytes);
        return type === null ? null : { bytes, type };
    };
    const [display, thumbnail] = await Promise.all([
        read('display'),
        read('thumbnail'),
    ]);
    if (display === null || thumbnail === null) return null;
    return storePhoto(stores.PHOTOS, ownerId, { display, thumbnail });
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
