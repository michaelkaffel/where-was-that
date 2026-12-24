import type { PhotoSize, Place } from '@wwt/shared';

/**
 * Where a place's photo is served, or null without one. The key changes with
 * each new photo, so the address does too and a cached copy is never stale.
 */
export const photoUrl = (
    { id, imageKey }: Pick<Place, 'id' | 'imageKey'>,
    size: PhotoSize,
): string | null =>
    imageKey === null
        ? null
        : `/api/places/${id}/photo/${size}?v=${encodeURIComponent(imageKey)}`;
