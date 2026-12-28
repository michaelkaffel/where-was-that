import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

export const TABS = ['places', 'friends', 'activity'] as const;

export type DashboardTab = (typeof TABS)[number];

/** The panel's open tab, kept in the address as `?tab=friends`. */
export const useDashboardTab = () => {
    const [params, setParams] = useSearchParams();
    const tab = TABS.find((each) => each === params.get('tab')) ?? 'places';
    const setTab = useCallback(
        (next: string) =>
            setParams(
                (current) => {
                    const changed = new URLSearchParams(current);
                    if (next === 'places') changed.delete('tab');
                    else changed.set('tab', next);
                    return changed;
                },
                // Back leaves the page, not each tab looked at.
                { replace: true },
            ),
        [setParams],
    );
    return { tab, setTab };
};
