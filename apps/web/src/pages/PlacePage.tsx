import type { Category, Place } from '@wwt/shared';
import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import CategoriesError from '../categories/CategoriesError';
import CategoryDot from '../categories/CategoryDot';
import { categoryColor } from '../categories/color';
import { useCategories } from '../categories/queries';
import Alert from '../components/Alert';
import Button from '../components/Button';
import ConfirmDelete from '../components/ConfirmDelete';
import PageLayout from '../components/PageLayout';
import Map from '../map/Map';
import NotesSection from '../notes/NotesSection';
import photoStyles from '../photos/photos.module.css';
import { photoUrl } from '../photos/url';
import { formatCoordinates, googleMapsUrl } from '../places/coordinates';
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
import VisitedOn from '../places/VisitedOn';

const FavoriteButton = ({ place }: { place: Place }) => {
    const favorite = useSetFavorite(place.id);
    return (
        <>
            <Button
                variant="secondary"
                inline
                aria-pressed={place.isFavorite}
                onClick={() => {
                    // One at a time, so answers can't arrive out of order.
                    if (!favorite.isPending) favorite.mutate(!place.isFavorite);
                }}
            >
                <span aria-hidden="true">{place.isFavorite ? '★' : '☆'}</span>
                Favorite
            </Button>
            {favorite.error !== null && (
                <Alert tone="error">{placeMessage(favorite.error)}</Alert>
            )}
        </>
    );
};

const PlaceDetails = ({
    place,
    category,
}: {
    place: Place;
    category: Category | undefined;
}) => {
    const { title, lat, lng } = place;
    const color = category && categoryColor(category.color);
    const photo = photoUrl(place, 'display');
    const pins = useMemo(
        () => [{ id: 'place', label: title, lat, lng, color }],
        [title, lat, lng, color],
    );
    return (
        <>
            {photo !== null && (
                <img
                    src={photo}
                    alt={`Photo of ${title}`}
                    className={photoStyles.photo}
                />
            )}
            <div className={styles.section}>
                {category !== undefined && (
                    <p>
                        <CategoryDot color={category.color} />{' '}
                        <Link to={`/categories/${category.id}`}>
                            {category.name}
                        </Link>
                    </p>
                )}
                <p>
                    <VisitedOn day={place.visitedOn} />
                </p>
                {place.addressText !== null && (
                    <p className={styles.text}>{place.addressText}</p>
                )}
                {place.description !== '' && (
                    <p className={styles.text}>{place.description}</p>
                )}
            </div>
            <div className={styles.pin}>
                <Map label={`Map of ${title}`} pins={pins} />
                <p className={styles.note}>
                    Coordinates: {formatCoordinates(place)}
                </p>
                <p>
                    <a
                        href={googleMapsUrl(place)}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Open in Google Maps
                    </a>
                </p>
            </div>
        </>
    );
};

const PlaceView = ({ id }: { id: string }) => {
    const { data: places, isPending, refetch } = usePlaces();
    const categories = useCategories();
    const update = useUpdatePlace(id);
    const savePhoto = useSavePhoto();
    const remove = useDeletePlace();
    const [open, setOpen] = useState<'edit' | 'delete' | null>(null);

    if (remove.isSuccess) {
        const { categoryId } = remove.variables;
        return <Navigate to={`/categories/${categoryId}`} replace />;
    }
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
            <PlaceDetails
                place={place}
                category={categories.data?.find(
                    (category) => category.id === place.categoryId,
                )}
            />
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
                    <FavoriteButton place={place} />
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
