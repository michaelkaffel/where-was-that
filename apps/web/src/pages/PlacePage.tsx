import type { Category, Place } from '@wwt/shared';
import { type ReactNode, useMemo, useState } from 'react';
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
import AddPhoto from '../photos/AddPhoto';
import { photoUrl } from '../photos/url';
import FavoriteButton from '../places/FavoriteButton';
import PlaceForm from '../places/PlaceForm';
import PlaceLayout from '../places/PlaceLayout';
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

const OwnPlace = ({
    place,
    categories,
    onEdit,
    end,
}: {
    place: Place;
    categories: Category[];
    onEdit: () => void;
    end: ReactNode;
}) => {
    const { id, title, lat, lng } = place;
    const category = categories.find((each) => each.id === place.categoryId);
    const color = category && categoryColor(category.color);
    // The same one each time, or the map would draw its pin again.
    const pin = useMemo(
        () => ({ id, label: title, lat, lng, color }),
        [id, title, lat, lng, color],
    );
    return (
        <PlaceLayout
            place={place}
            photo={photoUrl(place, 'display')}
            pin={pin}
            category={
                category && (
                    <>
                        <CategoryDot color={category.color} />{' '}
                        <Link to={onlyCategoryPath(category.id, categories)}>
                            {category.name}
                        </Link>
                    </>
                )
            }
            actions={
                <>
                    <Favorite place={place} />
                    <Button variant="secondary" inline onClick={onEdit}>
                        Edit
                    </Button>
                    {place.imageKey === null && <AddPhoto placeId={id} />}
                </>
            }
            end={end}
        >
            <NotesSection placeId={id} />
            <ShareSection placeId={id} />
        </PlaceLayout>
    );
};

const PlaceView = ({ id }: { id: string }) => {
    const { data: places, isPending, refetch } = usePlaces();
    const categories = useCategories();
    const update = useUpdatePlace(id);
    const savePhoto = useSavePhoto();
    const remove = useDeletePlace();
    const [open, setOpen] = useState<'edit' | 'delete' | null>(null);
    /** The page and its form are each read from the top. */
    const show = (next: 'edit' | null) => {
        setOpen(next);
        window.scrollTo(0, 0);
    };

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
                            show(null);
                        }}
                        onCancel={() => show(null)}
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
        <OwnPlace
            place={place}
            categories={categories.data ?? []}
            onEdit={() => show('edit')}
            end={
                open === 'delete' ? (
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
                    <div>
                        <Button
                            variant="quietDanger"
                            inline
                            onClick={() => setOpen('delete')}
                        >
                            Delete place…
                        </Button>
                    </div>
                )
            }
        />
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
