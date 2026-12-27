import {
    type ActivityFilter,
    type ActivityPage,
    activityPageSchema,
} from '@wwt/shared';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { request } from '../api/request';

export const ACTIVITY_KEY = ['activity'];

/** The user's activity feed (DESIGN.md, Dashboard), a page at a time. */
export const useActivity = (filter: ActivityFilter) =>
    useInfiniteQuery({
        queryKey: [...ACTIVITY_KEY, filter],
        queryFn: ({ pageParam }) => {
            const query = new URLSearchParams({ filter });
            if (pageParam !== null) query.set('before', pageParam);
            return request(`/activity?${query}`, activityPageSchema);
        },
        initialPageParam: null as string | null,
        getNextPageParam: (page: ActivityPage) => page.nextCursor,
        // Most things the user does add to it, so each visit asks again.
        staleTime: 0,
        // Until the next filter's is in, so the page keeps its height.
        placeholderData: keepPreviousData,
    });
