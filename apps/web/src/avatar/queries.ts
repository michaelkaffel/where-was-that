import { avatarChangeSchema } from '@wwt/shared';
import { request } from '../api/request';
import { compressAvatar } from '../photos/compress';

const PATH = '/users/me/avatar';

/** Photos can take a while on a weak signal. */
const UPLOAD_TIMEOUT_MS = 30_000;

/** Thrown when this browser can't open the chosen file. */
export class UnreadablePhoto extends Error {}

/** Crops, shrinks and saves the signed-in user's photo. */
export const uploadAvatar = async (file: File) => {
    const body = new FormData();
    try {
        body.set('avatar', await compressAvatar(file));
    } catch {
        throw new UnreadablePhoto();
    }
    return request(PATH, avatarChangeSchema, {
        method: 'PUT',
        body,
        timeoutMs: UPLOAD_TIMEOUT_MS,
    });
};

export const removeAvatar = () =>
    request(PATH, avatarChangeSchema, { method: 'DELETE' });
