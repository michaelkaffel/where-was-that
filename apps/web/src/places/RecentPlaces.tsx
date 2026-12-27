import { useCategories } from '../categories/queries';
import Pane from '../components/Pane';
import { photoUrl } from '../photos/url';
import { placePath } from './paths';
import PlaceItem from './PlaceItem';
import styles from './places.module.css';
import { usePlaces } from './queries';

/** The rest are on their category's page. */
const SHOWN = 20;

/** The dashboard's places, the latest added first. */
const RecentPlaces = () => {
    const { data: places, isPending } = usePlaces();
    const { data: categories } = useCategories();
    return (
        <Pane title="Recently added">
            {places === undefined ? (
                isPending ? (
                    <p>Loading your places…</p>
                ) : (
                    // The map above says so too, and can try again.
                    <p>Your places couldn’t be loaded.</p>
                )
            ) : places.length === 0 ? (
                <p>Nothing yet. The places you add show up here.</p>
            ) : (
                <ul className={styles.list} aria-label="Recently added places">
                    {places.slice(0, SHOWN).map((place) => (
                        <PlaceItem
                            key={place.id}
                            place={place}
                            to={placePath(place.id)}
                            photo={photoUrl(place, 'thumbnail')}
                        >
                            <span>
                                {
                                    categories?.find(
                                        ({ id }) => id === place.categoryId,
                                    )?.name
                                }
                            </span>
                        </PlaceItem>
                    ))}
                </ul>
            )}
        </Pane>
    );
};

export default RecentPlaces;
