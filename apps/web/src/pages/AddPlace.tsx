import { useNavigate, useSearchParams } from 'react-router';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import CategoriesError from '../categories/CategoriesError';
import { useCategories } from '../categories/queries';
import PageLayout from '../components/PageLayout';
import PlaceForm from '../places/PlaceForm';

const TITLE = 'Add a place';

const AddPlaceView = () => {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const { data: categories, isPending, refetch } = useCategories();
    if (categories === undefined) {
        return isPending ? (
            <p>Loading…</p>
        ) : (
            <CategoriesError onRetry={() => void refetch()} />
        );
    }
    // Only one of the user's own: the address may be old, or typed.
    const from = categories.find(({ id }) => id === params.get('category'));
    return (
        <PlaceForm
            categories={categories}
            initialCategoryId={from?.id ?? ''}
            // Replaced, so going back doesn't reopen an empty form.
            onSaved={({ categoryId }) =>
                void navigate(`/categories/${categoryId}`, { replace: true })
            }
            onCancel={() =>
                void navigate(
                    from === undefined ? '/' : `/categories/${from.id}`,
                    { replace: true },
                )
            }
        />
    );
};

/** The place form, at `/places/new`, or `?category=` from a category's page. */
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
