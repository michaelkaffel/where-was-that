import { type Category, newId, type SharedPlace } from '@wwt/shared';
import { type SyntheticEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import CategoriesError from '../categories/CategoriesError';
import { useCategories } from '../categories/queries';
import Alert from '../components/Alert';
import Button from '../components/Button';
import SelectField from '../components/SelectField';
import { placePath } from '../places/paths';
import styles from '../places/places.module.css';
import { placeMessage, useCopyPlace, usePlaces } from '../places/queries';
import { useForgetShared } from './queries';
import shareStyles from './sharing.module.css';

type FormProps = {
    place: SharedPlace;
    categories: Category[];
    onClose: () => void;
};

const CopyForm = ({ place, categories, onClose }: FormProps) => {
    const copy = useCopyPlace(place.id);
    // One id for every try, so a retry can't save it twice.
    const [id] = useState(newId);
    // Theirs is likely called the same, as the defaults are.
    const [categoryId, setCategoryId] = useState(
        () =>
            categories.find(
                ({ name }) =>
                    name.toLowerCase() === place.categoryName.toLowerCase(),
            )?.id ?? '',
    );

    const [removeShared, setRemoveShared] = useState(false);
    const navigate = useNavigate();
    const forget = useForgetShared();

    /** The original's page is no longer the user's to see. */
    const leave = async () => {
        await navigate(placePath(id), { replace: true });
        await forget(place.id);
    };

    const submit = (event: SyntheticEvent) => {
        event.preventDefault();
        copy.mutate(
            { id, categoryId, removeShared },
            { onSuccess: () => (removeShared ? void leave() : onClose()) },
        );
    };

    return (
        <form className={styles.form} onSubmit={submit}>
            <SelectField
                label="Save it in"
                hint="You get the photo, description, date and pin, to change as you like. Notes aren’t copied."
                required
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
            >
                <option value="" disabled>
                    Choose a category
                </option>
                {categories.map(({ id: each, name }) => (
                    <option key={each} value={each}>
                        {name}
                    </option>
                ))}
            </SelectField>
            <label className={shareStyles.choice}>
                <input
                    type="checkbox"
                    checked={removeShared}
                    onChange={(event) => setRemoveShared(event.target.checked)}
                />
                <span className={shareStyles.names}>
                    Also remove it from Shared with me
                    <span className={styles.note}>
                        You’ll no longer see {place.owner.displayName}’s{' '}
                        {place.notes === null ? 'updates' : 'notes or updates'}.
                    </span>
                </span>
            </label>
            {copy.error !== null && (
                <Alert tone="error">{placeMessage(copy.error)}</Alert>
            )}
            <div className={styles.actions}>
                <Button
                    type="submit"
                    inline
                    busy={copy.isPending}
                    busyText="Saving…"
                >
                    Save copy
                </Button>
                <Button
                    variant="secondary"
                    inline
                    disabled={copy.isPending}
                    onClick={onClose}
                >
                    Cancel
                </Button>
            </div>
        </form>
    );
};

/** Saves a friend's place as the user's own, or leads to the copy they have. */
const SaveCopy = ({ place }: { place: SharedPlace }) => {
    const places = usePlaces();
    const categories = useCategories();
    const [open, setOpen] = useState(false);

    const saved = places.data?.find(
        ({ copiedFromPlaceId }) => copiedFromPlaceId === place.id,
    );
    if (saved !== undefined) {
        return (
            <p role="status">
                You’ve saved a copy.{' '}
                <Link to={placePath(saved.id)}>View your copy</Link>
            </p>
        );
    }
    // Until it's known whether there's a copy.
    if (places.isPending) return null;
    if (!open) {
        return (
            <div className={styles.actions}>
                <Button inline onClick={() => setOpen(true)}>
                    Save a copy…
                </Button>
            </div>
        );
    }
    if (categories.data === undefined) {
        return categories.isPending ? (
            <p>Loading…</p>
        ) : (
            <CategoriesError onRetry={() => void categories.refetch()} />
        );
    }
    return (
        <CopyForm
            place={place}
            categories={categories.data}
            onClose={() => setOpen(false)}
        />
    );
};

export default SaveCopy;
