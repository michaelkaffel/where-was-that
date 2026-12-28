import { useSearchParams } from 'react-router';

/** Whose places the main map shows, all to start. */
export const WHOSE = ['all', 'mine', 'shared'] as const;

export type Whose = (typeof WHOSE)[number];

/** Kept in the address as `?show=mine`, as the favorites filter is. */
export const useWhose = () => {
    const [params, setParams] = useSearchParams();
    const whose = WHOSE.find((each) => each === params.get('show')) ?? 'all';
    const setWhose = (next: Whose) =>
        setParams((current) => {
            const changed = new URLSearchParams(current);
            if (next === 'all') changed.delete('show');
            else changed.set('show', next);
            return changed;
        });
    return { whose, setWhose };
};
