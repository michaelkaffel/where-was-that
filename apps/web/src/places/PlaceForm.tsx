import {
    type Category,
    categoryNameSchema,
    nextCategoryColor,
    type Place,
} from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import { flushSync } from 'react-dom';
import ColorPicker from '../categories/ColorPicker';
import { categoryMessage, useCreateCategory } from '../categories/queries';
import Alert from '../components/Alert';
import Button from '../components/Button';
import SelectField from '../components/SelectField';
import TextAreaField from '../components/TextAreaField';
import TextField from '../components/TextField';
import PhotoField, { type PhotoChange } from '../photos/PhotoField';
import { photoUrl } from '../photos/url';
import { formatCoordinates, parseCoordinates } from './coordinates';
import PinField from './PinField';
import styles from './places.module.css';
import { type PlaceFields, placeFieldsSchema, placeMessage } from './queries';

/** The category picker's option for making one; never a real id. */
const NEW_CATEGORY = 'new';

type Values = {
    title: string;
    categoryId: string;
    newCategory: string;
    pin: string;
    addressText: string;
    visitedOn: string;
    description: string;
};
type Errors = Partial<Record<keyof Values, string>>;

/** Today where the person is, which near midnight isn't today in UTC. */
const today = () => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
};

const fields = placeFieldsSchema.shape;

const check = (values: Values): Errors => {
    const errors: Errors = {};
    if (!fields.title.safeParse(values.title).success) {
        errors.title = 'Use 1 to 100 characters.';
    }
    if (values.categoryId === '') {
        errors.categoryId = 'Choose a category.';
    }
    if (
        values.categoryId === NEW_CATEGORY &&
        !categoryNameSchema.safeParse(values.newCategory).success
    ) {
        errors.newCategory = 'Use 1 to 40 characters.';
    }
    if (parseCoordinates(values.pin) === null) {
        errors.pin =
            values.pin.trim() === ''
                ? 'Drop a pin on the map, or use your location.'
                : 'Use latitude, then longitude, such as 44.42, -121.8.';
    }
    if (values.addressText.trim().length > 300) {
        errors.addressText = 'Use at most 300 characters.';
    }
    if (!fields.visitedOn.safeParse(values.visitedOn).success) {
        errors.visitedOn = 'Choose the day you visited.';
    }
    if (!fields.description.safeParse(values.description).success) {
        errors.description = 'Use at most 5,000 characters.';
    }
    return errors;
};

type Props = {
    categories: Category[];
    /** The place being edited; a new place without one. */
    place?: Place;
    /** For a new place: the one category that was on when it was opened. */
    initialCategoryId?: string;
    submitText: string;
    /** Saves what was filled in; a rejection is explained in the form. */
    onSave: (fields: PlaceFields, photo: PhotoChange) => Promise<unknown>;
    onCancel: () => void;
};

/** Adds or edits a place (DESIGN.md, Places and notes). */
const PlaceForm = ({
    categories,
    place,
    initialCategoryId = '',
    submitText,
    onSave,
    onCancel,
}: Props) => {
    const [values, setValues] = useState<Values>(() => ({
        title: place?.title ?? '',
        categoryId: place?.categoryId ?? initialCategoryId,
        newCategory: '',
        pin: place === undefined ? '' : formatCoordinates(place),
        addressText: place?.addressText ?? '',
        visitedOn: place?.visitedOn ?? today(),
        description: place?.description ?? '',
    }));
    const [newColor, setNewColor] = useState(() =>
        nextCategoryColor(categories.map(({ color }) => color)),
    );
    const [photo, setPhoto] = useState<PhotoChange>();
    const [photoBusy, setPhotoBusy] = useState(false);
    const [errors, setErrors] = useState<Errors>({});
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const createCategory = useCreateCategory();

    const set = (field: keyof Values) => (value: string) =>
        setValues((current) => ({ ...current, [field]: value }));

    /** The chosen category's id, first adding it if it's new. */
    const saveCategory = async (): Promise<string | null> => {
        if (values.categoryId !== NEW_CATEGORY) return values.categoryId;
        try {
            const { id: created } = await createCategory.mutateAsync({
                name: values.newCategory.trim(),
                color: newColor,
            });
            // Chosen from here on, so a retry doesn't add it again.
            set('categoryId')(created);
            return created;
        } catch (failure) {
            setError(categoryMessage(failure as Error));
            return null;
        }
    };

    const save = async () => {
        const categoryId = await saveCategory();
        if (categoryId === null) return;
        try {
            await onSave(
                placeFieldsSchema.parse({
                    ...parseCoordinates(values.pin),
                    categoryId,
                    title: values.title,
                    description: values.description,
                    addressText: values.addressText.trim() || null,
                    visitedOn: values.visitedOn,
                }),
                photo,
            );
        } catch (failure) {
            setError(placeMessage(failure as Error));
        }
    };

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = event.currentTarget;
        const found = check(values);
        // Rendered at once, to find the first field marked invalid: it may
        // be a screen or two above the button.
        flushSync(() => {
            setError(null);
            setErrors(found);
        });
        if (Object.keys(found).length > 0) {
            form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
            return;
        }
        setBusy(true);
        await save();
        setBusy(false);
    };

    return (
        <form
            className={styles.form}
            noValidate
            onSubmit={(event) => void submit(event)}
        >
            <TextField
                label="Title"
                autoComplete="off"
                required
                maxLength={100}
                value={values.title}
                error={errors.title}
                onChange={(event) => set('title')(event.target.value)}
            />
            <SelectField
                label="Category"
                required
                value={values.categoryId}
                error={errors.categoryId}
                onChange={(event) => set('categoryId')(event.target.value)}
            >
                <option value="" disabled>
                    Choose a category
                </option>
                {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                        {category.name}
                    </option>
                ))}
                <option value={NEW_CATEGORY}>New category…</option>
            </SelectField>
            {values.categoryId === NEW_CATEGORY && (
                <>
                    <TextField
                        label="New category’s name"
                        autoComplete="off"
                        required
                        maxLength={40}
                        value={values.newCategory}
                        error={errors.newCategory}
                        onChange={(event) =>
                            set('newCategory')(event.target.value)
                        }
                    />
                    <ColorPicker value={newColor} onChange={setNewColor} />
                </>
            )}
            <PinField
                value={values.pin}
                error={errors.pin}
                onChange={set('pin')}
                onPickAddress={set('addressText')}
                onFindAddress={(addressText, pin) =>
                    // Never over an address someone typed, nor for a pin
                    // that has moved since.
                    setValues((current) =>
                        current.addressText.trim() === '' && current.pin === pin
                            ? { ...current, addressText }
                            : current,
                    )
                }
            />
            <TextField
                label="Address (optional)"
                hint="A street, town or trailhead, in your own words."
                autoComplete="off"
                maxLength={300}
                value={values.addressText}
                error={errors.addressText}
                onChange={(event) => set('addressText')(event.target.value)}
            />
            <TextField
                label="Date visited"
                type="date"
                required
                value={values.visitedOn}
                error={errors.visitedOn}
                onChange={(event) => set('visitedOn')(event.target.value)}
            />
            <TextAreaField
                label="Description (optional)"
                maxLength={5000}
                value={values.description}
                error={errors.description}
                onChange={(event) => set('description')(event.target.value)}
            />
            <PhotoField
                savedUrl={
                    place === undefined ? null : photoUrl(place, 'display')
                }
                change={photo}
                onChange={setPhoto}
                onBusy={setPhotoBusy}
            />
            {error !== null && <Alert tone="error">{error}</Alert>}
            <div className={styles.actions}>
                <Button
                    type="submit"
                    inline
                    busy={busy}
                    busyText="Saving…"
                    disabled={photoBusy}
                >
                    {submitText}
                </Button>
                <Button
                    variant="secondary"
                    inline
                    disabled={busy}
                    onClick={onCancel}
                >
                    Cancel
                </Button>
            </div>
        </form>
    );
};

export default PlaceForm;
