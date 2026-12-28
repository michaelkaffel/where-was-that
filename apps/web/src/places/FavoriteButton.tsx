import Alert from '../components/Alert';
import Button from '../components/Button';
import Star from '../components/Star';

type Props = {
    isFavorite: boolean;
    /** While a change is under way, another is ignored. */
    busy: boolean;
    /** Why the last change failed, in words. */
    error: string | null;
    onChange: (isFavorite: boolean) => void;
};

/** Stars a place, the user's own or a friend's. */
const FavoriteButton = ({ isFavorite, busy, error, onChange }: Props) => (
    <>
        <Button
            variant="secondary"
            inline
            aria-pressed={isFavorite}
            onClick={() => {
                // One at a time, so answers can't arrive out of order.
                if (!busy) onChange(!isFavorite);
            }}
        >
            <Star filled={isFavorite} />
            Favorite
        </Button>
        {error !== null && <Alert tone="error">{error}</Alert>}
    </>
);

export default FavoriteButton;
