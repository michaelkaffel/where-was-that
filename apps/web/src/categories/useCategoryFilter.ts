import type { Category } from '@wwt/shared';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useCategories } from './queries';

const NONE: Category[] = [];

/**
 * Which of the user's categories the dashboard shows, all to start. The ones
 * turned off are kept in the address (`?off=<id>,<id>`), so a category made
 * later starts on.
 */
export const useCategoryFilter = () => {
    const categories = useCategories().data ?? NONE;
    const [params, setParams] = useSearchParams();
    const inAddress = params.get('off');
    const off = useMemo(() => {
        const ids = new Set(inAddress?.split(','));
        // Only ones that exist: a deleted one can't be turned back on.
        return new Set(
            categories.map(({ id }) => id).filter((id) => ids.has(id)),
        );
    }, [categories, inAddress]);

    const setOff = (ids: string[]) =>
        setParams(
            (current) => {
                const changed = new URLSearchParams(current);
                if (ids.length === 0) changed.delete('off');
                else changed.set('off', ids.join(','));
                return changed;
            },
            // Back leaves the page, not each one clicked on the way.
            { replace: true },
        );

    const on = categories.filter(({ id }) => !off.has(id));
    return {
        off,
        /** The only one that's on, if there is just one of several. */
        only: on.length === 1 && off.size > 0 ? on[0] : undefined,
        toggle: (id: string) =>
            setOff(
                off.has(id)
                    ? [...off].filter((each) => each !== id)
                    : [...off, id],
            ),
        /** Turns the rest on, or with every one on, all of them off. */
        toggleAll: () =>
            setOff(off.size > 0 ? [] : categories.map(({ id }) => id)),
    };
};
