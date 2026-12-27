import { type NotificationPage, notificationPageSchema } from '@wwt/shared';
import {
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { request, requestNothing } from '../api/request';

// In-app notifications (DESIGN.md, Friends and sharing). While the app is open and
// in view it asks for new ones once a minute.

/** All of them: the list and the count. */
export const NOTIFICATIONS_KEY = ['notifications'];
const COUNT_KEY = [...NOTIFICATIONS_KEY, 'unread'];
const LIST_KEY = [...NOTIFICATIONS_KEY, 'list'];
const EVERY_MINUTE = 60_000;

/** How many are unread, for the badge. Shared by every page's header. */
export const useUnreadCount = (signedIn: boolean): number => {
    const { data } = useQuery({
        queryKey: COUNT_KEY,
        queryFn: () =>
            request('/notifications?limit=1', notificationPageSchema),
        select: (page) => page.unreadCount,
        enabled: signedIn,
        refetchInterval: EVERY_MINUTE,
    });
    return data ?? 0;
};

/** The notifications, the latest first, a page at a time. */
export const useNotifications = () =>
    useInfiniteQuery({
        queryKey: LIST_KEY,
        queryFn: ({ pageParam }) =>
            request(
                pageParam === null
                    ? '/notifications'
                    : `/notifications?before=${pageParam}`,
                notificationPageSchema,
            ),
        initialPageParam: null as string | null,
        getNextPageParam: (page: NotificationPage) => page.nextCursor,
        refetchInterval: EVERY_MINUTE,
        // Loaded afresh on each visit, so what's been read isn't new again.
        gcTime: 0,
        staleTime: 0,
    });

/** Marks what's been shown as read; the badge then counts what's left. */
export const useMarkRead = () => {
    const client = useQueryClient();
    return useMutation({
        mutationFn: (ids: string[]) =>
            requestNothing('/notifications/read', {
                method: 'POST',
                body: { ids },
            }),
        onSuccess: () => client.invalidateQueries({ queryKey: COUNT_KEY }),
    });
};
