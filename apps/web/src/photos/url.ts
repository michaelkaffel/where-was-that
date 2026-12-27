import type { PhotoSize, Place } from '@wwt/shared';

const urlUnder =
    (base: string) =>
    (
        { id, imageKey }: Pick<Place, 'id' | 'imageKey'>,
        size: PhotoSize,
    ): string | null =>
        imageKey === null
            ? null
            : `/api/${base}/${id}/photo/${size}?v=${encodeURIComponent(imageKey)}`;

/**
 * Where a place's photo is served, or null without one. The key changes with
 * each new photo, so the address does too and a cached copy is never stale.
 */
export const photoUrl = urlUnder('places');

/** The same for a place a friend shares. */
export const sharedPhotoUrl = urlUnder('shared');
