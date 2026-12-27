import { type ActivityFilter, activityFilterSchema } from '@wwt/shared';
import { useSearchParams } from 'react-router';

/** Kept in the address as `?activity=mine`, as the map's filters are. */
export const useActivityFilter = () => {
    const [params, setParams] = useSearchParams();
    const parsed = activityFilterSchema.safeParse(params.get('activity'));
    const setFilter = (next: ActivityFilter) =>
        setParams(
            (current) => {
                const changed = new URLSearchParams(current);
                if (next === 'all') changed.delete('activity');
                else changed.set('activity', next);
                return changed;
            },
            // The feed is down the page; don't jump to the top.
            { preventScrollReset: true },
        );
    return { filter: parsed.success ? parsed.data : 'all', setFilter } as const;
};
