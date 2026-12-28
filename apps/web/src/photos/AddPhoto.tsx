import { useState } from 'react';
import Alert from '../components/Alert';
import { placeMessage, useSavePhoto } from '../places/queries';
import { compressPhoto } from './compress';
import { UNREADABLE } from './messages';
import PickPhoto from './PickPhoto';

/** Gives a place without a photo one, saved as soon as it's chosen. */
const AddPhoto = ({ placeId }: { placeId: string }) => {
    const savePhoto = useSavePhoto();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const add = async (file: File) => {
        setError(null);
        setBusy(true);
        const photo = await compressPhoto(file).catch(() => null);
        if (photo === null) {
            setError(UNREADABLE);
        } else {
            try {
                await savePhoto.mutateAsync({ id: placeId, photo });
            } catch (failure) {
                setError(placeMessage(failure as Error));
            }
        }
        setBusy(false);
    };

    return (
        <>
            <PickPhoto
                variant="primary"
                busy={busy}
                busyText="Adding…"
                onPick={(file) => void add(file)}
            >
                Add a photo
            </PickPhoto>
            {error !== null && <Alert tone="error">{error}</Alert>}
        </>
    );
};

export default AddPhoto;
