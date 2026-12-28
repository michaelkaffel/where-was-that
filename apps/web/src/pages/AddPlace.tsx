import { newId } from '@wwt/shared';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import CategoriesError from '../categories/CategoriesError';
import { useCategories } from '../categories/queries';
import PageLayout from '../components/PageLayout';
import { onlyCategoryPath, pickedPlacePath } from '../dashboard/paths';
import PlaceForm from '../places/PlaceForm';
import { useCreatePlace, useSavePhoto } from '../places/queries';

const TITLE = 'Add a place';

const AddPlaceView = () => {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const create = useCreatePlace();
    const savePhoto = useSavePhoto();
    // One id for every try, so a retry can't save the place twice.
    const [id] = useState(newId);
    const { data: categories, isPending, refetch } = useCategories();
    if (categories === undefined) {
        return isPending ? (
            <p>Loading…</p>
        ) : (
            <CategoriesError onRetry={() => void refetch()} />
        );
    }
    // Only one of the user's own: the address may be old, or typed.
    const from = categories.find(
        (category) => category.id === params.get('category'),
    );
    return (
        <PlaceForm
            categories={categories}
            initialCategoryId={from?.id}
            submitText="Save place"
            onSave={async (fields, photo) => {
                await create.mutateAsync({
                    ...fields,
                    id,
                    capturedAt: new Date().toISOString(),
                });
                if (photo) await savePhoto.mutateAsync({ id, photo });
                // Replaced, so going back doesn't reopen an empty form.
                await navigate(pickedPlacePath(id), { replace: true });
            }}
            onCancel={() =>
                void navigate(
                    from === undefined
                        ? '/'
                        : onlyCategoryPath(from.id, categories),
                    { replace: true },
                )
            }
        />
    );
};

/** The place form, at `/places/new`, or `?category=` with one turned on. */
const AddPlace = () => {
    const { user } = useSession();
    if (user === null) return <SignInGate title={TITLE} />;
    return (
        <PageLayout title={TITLE}>
            <AddPlaceView />
        </PageLayout>
    );
};

export default AddPlace;
