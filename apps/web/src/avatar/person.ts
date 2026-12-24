// A person's picture when they have no photo (DESIGN.md, Account settings).

/** The `--avatar-*` colors in styles/tokens.css. */
export const AVATAR_COLORS = [
    'pine',
    'river',
    'olive',
    'rust',
    'red',
    'bark',
] as const;

/** The first letters of the first and last names, or of the only one. */
export const initials = (name: string): string => {
    const words = name.trim().split(/\s+/);
    const ends = words.length > 1 ? [words[0], words.at(-1)] : [words[0]];
    return (
        ends
            // Whole characters, so an emoji or accent isn't cut in half.
            .map((word) => Array.from(word ?? '')[0] ?? '')
            .join('')
            .toUpperCase()
    );
};

/** One of the colors, always the same for the same user. */
export const avatarColor = (userId: string): string => {
    let sum = 0;
    for (const character of userId) sum += character.charCodeAt(0);
    return `var(--avatar-${AVATAR_COLORS[sum % AVATAR_COLORS.length] ?? 'pine'})`;
};

/**
 * Where a user's photo is served, or null without one. The key changes with
 * each new photo, so a cached copy is never stale.
 */
export const avatarUrl = (id: string, avatarKey: string | null) =>
    avatarKey === null
        ? null
        : `/api/users/${id}/avatar?v=${encodeURIComponent(avatarKey)}`;
