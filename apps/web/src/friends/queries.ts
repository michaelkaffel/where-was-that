import {
    acceptInviteResultSchema,
    blockListSchema,
    FRIEND_REQUESTS_PER_DAY,
    friendListSchema,
    friendRequestsSchema,
    inviteDetailsSchema,
    INVITES_PER_DAY,
    inviteSchema,
    sendFriendRequestResultSchema,
} from '@wwt/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ACTIVITY_KEY } from '../activity/queries';
import { request, requestNothing, RequestError } from '../api/request';
import { messageFor } from '../auth/messages';
import { NOTIFICATIONS_KEY } from '../notifications/queries';
import { SHARED_KEY, SHARES_KEY } from '../sharing/keys';

// Friends, requests and blocks (DESIGN.md, Friends and sharing). One change
// can move someone between lists, so each change loads them all again.

export const FRIENDS_KEY = ['friends'];
const REQUESTS_KEY = ['friend-requests'];
const BLOCKS_KEY = ['blocks'];

export const useFriends = () =>
    useQuery({
        queryKey: FRIENDS_KEY,
        queryFn: () => request('/friends', friendListSchema),
        select: (list) => list.friends,
    });

export const useFriendRequests = () =>
    useQuery({
        queryKey: REQUESTS_KEY,
        queryFn: () => request('/friends/requests', friendRequestsSchema),
    });

export const useBlocked = () =>
    useQuery({
        queryKey: BLOCKS_KEY,
        queryFn: () => request('/blocks', blockListSchema),
        select: (list) => list.blocked,
    });

/**
 * Loads every list again, and what follows from a friendship: what's shared,
 * the activity feed and the notifications.
 * The change stays "under way" until they're in.
 */
const useReload = () => {
    const client = useQueryClient();
    return () =>
        Promise.all(
            [
                FRIENDS_KEY,
                REQUESTS_KEY,
                BLOCKS_KEY,
                SHARES_KEY,
                SHARED_KEY,
                ACTIVITY_KEY,
                NOTIFICATIONS_KEY,
            ].map((queryKey) => client.invalidateQueries({ queryKey })),
        );
};

export const useSendRequest = () => {
    const reload = useReload();
    return useMutation({
        mutationFn: (to: string) =>
            request('/friends/requests', sendFriendRequestResultSchema, {
                method: 'POST',
                body: { to },
            }),
        onSuccess: reload,
    });
};

/** Makes a link for one person. Its token is never sent again. */
export const useCreateInvite = () =>
    useMutation({
        mutationFn: () => request('/invites', inviteSchema, { method: 'POST' }),
    });

/** Who an invite link is from. */
export const useInviteDetails = (token: string | null) =>
    useQuery({
        queryKey: ['invite', token],
        queryFn: () =>
            request('/invites/look', inviteDetailsSchema, {
                method: 'POST',
                body: { token },
            }),
        enabled: token !== null,
        // Used up by accepting it, which mustn't replace the good news.
        staleTime: Infinity,
    });

export const useAcceptInvite = () => {
    const reload = useReload();
    return useMutation({
        mutationFn: (token: string) =>
            request('/invites/accept', acceptInviteResultSchema, {
                method: 'POST',
                body: { token },
            }),
        onSuccess: reload,
    });
};

const CHANGES = {
    accept: {
        method: 'POST',
        path: (id: string) => `/friends/requests/${id}/accept`,
    },
    decline: {
        method: 'POST',
        path: (id: string) => `/friends/requests/${id}/decline`,
    },
    cancel: {
        method: 'DELETE',
        path: (id: string) => `/friends/requests/${id}`,
    },
    unfriend: { method: 'DELETE', path: (id: string) => `/friends/${id}` },
    block: { method: 'POST', path: (id: string) => `/blocks/${id}` },
    unblock: { method: 'DELETE', path: (id: string) => `/blocks/${id}` },
} as const;

/**
 * One change to a person, by their id, or to a sent request, by its own.
 * When it's out of date (a 404), the lists load again to show why.
 */
export const useFriendChange = (change: keyof typeof CHANGES, id: string) => {
    const reload = useReload();
    const { method, path } = CHANGES[change];
    return useMutation({
        mutationFn: () => requestNothing(path(id), { method }),
        onSuccess: reload,
        onError: (error) =>
            error instanceof RequestError && error.status === 404
                ? reload()
                : undefined,
    });
};

const MESSAGES: Record<string, string> = {
    friend_is_you: 'That’s you. Enter a friend’s username or email.',
    already_friends: 'You’re already friends.',
    blocked_by_you:
        'You’ve blocked them. Unblock them in settings first, then send a request.',
    request_pending: 'You’ve already sent that request. It’s still pending.',
    friend_request_limit: `You can send ${FRIEND_REQUESTS_PER_DAY} requests a day. Try again tomorrow.`,
    invite_limit: `You can make ${INVITES_PER_DAY} invite links a day. Try again tomorrow.`,
    invite_gone:
        'This link has already been used, or it’s expired. Ask your friend for a new one.',
    invalid_request: 'Enter a username or an email address.',
    not_found: 'That’s no longer possible. The list is up to date now.',
};

/** What a failed friends request means to the person who made it. */
export const friendMessage = (error: Error): string => {
    const code = error instanceof RequestError ? error.code : '';
    return MESSAGES[code] ?? messageFor(code);
};
