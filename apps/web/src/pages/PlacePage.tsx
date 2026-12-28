import type { Category, Place } from '@wwt/shared';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import CategoriesError from '../categories/CategoriesError';
import CategoryDot from '../categories/CategoryDot';
import { categoryColor } from '../categories/color';
import { useCategories } from '../categories/queries';
import Button from '../components/Button';
import ConfirmDelete from '../components/ConfirmDelete';
import PageLayout from '../components/PageLayout';
import { onlyCategoryPath } from '../dashboard/paths';
import NotesSection from '../notes/NotesSection';
import { photoUrl } from '../photos/url';
import FavoriteButton from '../places/FavoriteButton';
import PlaceDetails from '../places/PlaceDetails';
import PlaceForm from '../places/PlaceForm';
import styles from '../places/places.module.css';
import PlacesError from '../places/PlacesError';
import {
    placeMessage,
    useDeletePlace,
    useSavePhoto,
    usePlaces,
    useSetFavorite,
    useUpdatePlace,
} from '../places/queries';
import ShareSection from '../sharing/ShareSection';

const Favorite = ({ place }: { place: Place }) => {
    const favorite = useSetFavorite(place.id);
    return (
        <FavoriteButton
            isFavorite={place.isFavorite}
            busy={favorite.isPending}
            error={
                favorite.error === null ? null : placeMessage(favorite.error)
            }
            onChange={favorite.mutate}
        />
    );
};

const OwnPlaceDetails = ({
    place,
    categories,
}: {
    place: Place;
    categories: Category[];
}) => {
    const category = categories.find(({ id }) => id === place.categoryId);
    return (
        <PlaceDetails
            place={place}
            photo={photoUrl(place, 'display')}
            color={category && categoryColor(category.color)}
        >
            {category !== undefined && (
                <p>
                    <CategoryDot color={category.color} />{' '}
                    <Link to={onlyCategoryPath(category.id, categories)}>
                        {category.name}
                    </Link>
                </p>
            )}
        </PlaceDetails>
    );
};

const PlaceView = ({ id }: { id: string }) => {
    const { data: places, isPending, refetch } = usePlaces();
    const categories = useCategories();
    const update = useUpdatePlace(id);
    const savePhoto = useSavePhoto();
    const remove = useDeletePlace();
    const [open, setOpen] = useState<'edit' | 'delete' | null>(null);

    if (remove.isSuccess) return <Navigate to="/" replace />;
    if (places === undefined) {
        return (
            <PageLayout title="Place">
                {isPending ? (
                    <p>Loading…</p>
                ) : (
                    <PlacesError onRetry={() => void refetch()} />
                )}
            </PageLayout>
        );
    }
    const place = places.find((each) => each.id === id);
    if (place === undefined) {
        // Just deleted here: the page is about to leave.
        if (remove.isPending) return null;
        return (
            <PageLayout title="Place not found">
                <p>
                    It may have been deleted. <Link to="/">Go home</Link>
                </p>
            </PageLayout>
        );
    }
    if (open === 'edit') {
        return (
            <PageLayout title="Edit place">
                {categories.data !== undefined ? (
                    <PlaceForm
                        categories={categories.data}
                        place={place}
                        submitText="Save changes"
                        onSave={async (fields, photo) => {
                            await update.mutateAsync(fields);
                            if (photo !== undefined) {
                                await savePhoto.mutateAsync({ id, photo });
                            }
                            setOpen(null);
                        }}
                        onCancel={() => setOpen(null)}
                    />
                ) : categories.isPending ? (
                    <p>Loading…</p>
                ) : (
                    <CategoriesError
                        onRetry={() => void categories.refetch()}
                    />
                )}
            </PageLayout>
        );
    }
    return (
        <PageLayout title={place.title}>
            <OwnPlaceDetails place={place} categories={categories.data ?? []} />
            {open === 'delete' ? (
                <ConfirmDelete
                    question={`Delete “${place.title}” and its ${place.imageKey === null ? 'notes' : 'photo and notes'}? This can’t be undone.`}
                    confirmText="Delete place"
                    error={
                        remove.error === null
                            ? null
                            : placeMessage(remove.error)
                    }
                    busy={remove.isPending}
                    onConfirm={() => remove.mutate(place)}
                    onCancel={() => {
                        remove.reset();
                        setOpen(null);
                    }}
                />
            ) : (
                <div className={styles.actions}>
                    <Favorite place={place} />
                    <Button
                        variant="secondary"
                        inline
                        onClick={() => setOpen('edit')}
                    >
                        Edit
                    </Button>
                    <Button
                        variant="secondary"
                        inline
                        onClick={() => setOpen('delete')}
                    >
                        Delete…
                    </Button>
                </div>
            )}
            <ShareSection placeId={place.id} />
            <NotesSection placeId={place.id} />
        </PageLayout>
    );
};

/** One place, with its notes (DESIGN.md, Places and notes). */
const PlacePage = () => {
    const { user } = useSession();
    const { id = '' } = useParams();
    if (user === null) return <SignInGate title="Place" />;
    // Keyed, so an open form never carries over to another place.
    return <PlaceView key={id} id={id} />;
};

export default PlacePage;
