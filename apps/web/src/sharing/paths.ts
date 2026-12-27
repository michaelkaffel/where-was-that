/** Everything shared with the user, or one friend's when given. */
export const sharedWithMePath = (friendId?: string) =>
    friendId === undefined ? '/shared' : `/shared?friend=${friendId}`;

export const sharedPlacePath = (id: string) => `/shared/${id}`;
