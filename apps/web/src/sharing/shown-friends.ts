import type { SharedPlace } from '@wwt/shared';
import { useSearchParams } from 'react-router';
import { ownersOf } from './pins';

/** In the address when every friend is switched off. */
const NOBODY = 'none';

/**
 * Whose places are shown, everyone's to start, kept in the address as
 * `?friend=<id>` for each, so one friend's places have a link of their own.
 */
export const useShownFriends = (places: SharedPlace[]) => {
    const [params, setParams] = useSearchParams();
    const owners = ownersOf(places);
    const asked = params.getAll('friend');
    const known = owners.filter(({ id }) => asked.includes(id));
    // A link to someone who has stopped sharing shows everyone's.
    const shown = new Set(
        (known.length > 0 || asked.includes(NOBODY) ? known : owners).map(
            ({ id }) => id,
        ),
    );

    const show = (ids: string[]) =>
        setParams((current) => {
            const next = new URLSearchParams(current);
            next.delete('friend');
            if (ids.length === 0) next.set('friend', NOBODY);
            else if (ids.length < owners.length) {
                for (const id of ids) next.append('friend', id);
            }
            return next;
        });
    const toggle = (id: string) =>
        show(
            owners
                .map((owner) => owner.id)
                .filter((each) => shown.has(each) !== (each === id)),
        );
    const showAll = () => show(owners.map(({ id }) => id));

    return { owners, shown, toggle, showAll };
};
