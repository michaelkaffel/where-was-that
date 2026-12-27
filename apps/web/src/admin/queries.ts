import {
    type AdminUserPage,
    adminUserPageSchema,
    type Plan,
} from '@wwt/shared';
import {
    keepPreviousData,
    useInfiniteQuery,
    useMutation,
    useQueryClient,
} from '@tanstack/react-query';
import { request, requestNothing, RequestError } from '../api/request';
import { messageFor } from '../auth/messages';

// The admin panel's accounts (DESIGN.md, Admin panel). The API checks the
// role on every request.

const USERS_KEY = ['admin-users'];

/** Accounts matching `search`, or all of them, a page at a time. */
export const useUsers = (search: string) =>
    useInfiniteQuery({
        queryKey: [...USERS_KEY, search],
        queryFn: ({ pageParam }) => {
            const query = new URLSearchParams();
            if (search !== '') query.set('q', search);
            if (pageParam !== null) query.set('before', pageParam);
            return request(
                `/admin/users?${query.toString()}`,
                adminUserPageSchema,
            );
        },
        initialPageParam: null as string | null,
        getNextPageParam: (page: AdminUserPage) => page.nextCursor,
        placeholderData: keepPreviousData,
    });

export const useSetPlan = (id: string) => {
    const client = useQueryClient();
    return useMutation({
        mutationFn: (plan: Plan) =>
            requestNothing(`/admin/users/${id}/plan`, {
                method: 'PUT',
                body: { plan },
            }),
        onSettled: () => client.invalidateQueries({ queryKey: USERS_KEY }),
    });
};

/** Emails them a link to set a new password. */
export const useSendPasswordReset = (id: string) =>
    useMutation({
        mutationFn: () =>
            requestNothing(`/admin/users/${id}/password-reset`, {
                method: 'POST',
            }),
    });

export const useDeleteUser = (id: string) => {
    const client = useQueryClient();
    return useMutation({
        mutationFn: () =>
            requestNothing(`/admin/users/${id}`, { method: 'DELETE' }),
        onSuccess: () => client.invalidateQueries({ queryKey: USERS_KEY }),
    });
};

export const needsRecentSignIn = (error: Error | null): boolean =>
    error instanceof RequestError && error.code === 'recent_sign_in_needed';

const MESSAGES: Record<string, string> = {
    not_found: 'That account no longer exists.',
    user_is_admin: 'An admin’s account can’t be deleted here.',
    recent_sign_in_needed:
        'Deleting an account needs a sign-in in the last 5 minutes.',
};

/** What a failed admin request means to the person who made it. */
export const adminMessage = (error: Error): string => {
    const code = error instanceof RequestError ? error.code : '';
    return MESSAGES[code] ?? messageFor(code);
};
