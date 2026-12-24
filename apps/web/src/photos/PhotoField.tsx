import { useEffect, useId, useState } from 'react';
import Button from '../components/Button';
import { compressPhoto, type Photo } from './compress';
import { UNREADABLE } from './messages';
import PickPhoto from './PickPhoto';
import styles from './photos.module.css';

/** A new photo, `null` to have none, or undefined to leave it as it is. */
export type PhotoChange = Photo | null | undefined;

type Props = {
    /** The saved photo's address, when there is one. */
    savedUrl: string | null;
    change: PhotoChange;
    onChange: (change: PhotoChange) => void;
    /** While a photo is being made smaller, so the form can wait for it. */
    onBusy: (busy: boolean) => void;
};

/** Chooses, replaces or removes a place's photo; phones offer the camera. */
const PhotoField = ({ savedUrl, change, onChange, onBusy }: Props) => {
    const id = useId();
    const [busy, setBusy] = useState(false);
    const [unreadable, setUnreadable] = useState(false);
    /** An address for the new photo, which isn't uploaded yet. */
    const [localUrl, setLocalUrl] = useState<string | null>(null);
    useEffect(
        () => () => {
            if (localUrl !== null) URL.revokeObjectURL(localUrl);
        },
        [localUrl],
    );
    const url = change === undefined ? savedUrl : change && localUrl;
    const hasPhoto = change === undefined ? savedUrl !== null : change !== null;

    const choose = async (file: File) => {
        setUnreadable(false);
        setBusy(true);
        onBusy(true);
        try {
            const photo = await compressPhoto(file);
            setLocalUrl(URL.createObjectURL(photo.display));
            onChange(photo);
        } catch {
            setUnreadable(true);
        }
        setBusy(false);
        onBusy(false);
    };

    return (
        <div className={styles.field} role="group" aria-labelledby={id}>
            <span id={id} className={styles.label}>
                Photo (optional)
            </span>
            {url !== null && (
                <img
                    src={url}
                    alt="The photo for this place"
                    className={styles.preview}
                />
            )}
            <div className={styles.actions}>
                <PickPhoto
                    busy={busy}
                    busyText="Preparing…"
                    onPick={(file) => void choose(file)}
                >
                    {hasPhoto ? 'Replace photo' : 'Add a photo'}
                </PickPhoto>
                {hasPhoto && (
                    <Button
                        variant="secondary"
                        inline
                        disabled={busy}
                        onClick={() => {
                            setUnreadable(false);
                            onChange(savedUrl === null ? undefined : null);
                        }}
                    >
                        Remove photo
                    </Button>
                )}
            </div>
            {unreadable && (
                <p role="alert" className={styles.error}>
                    {UNREADABLE}
                </p>
            )}
        </div>
    );
};

export default PhotoField;
