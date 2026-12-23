// SQLite reports a broken constraint only in the error's text, which Drizzle
// may wrap in an error of its own.

const mentions = (error: unknown, text: string): boolean => {
    for (let e: unknown = error; e instanceof Error; e = e.cause) {
        if (e.message.includes(text)) return true;
    }
    return false;
};

/** Whether a write failed because a unique value is already taken. */
export const isUniqueViolation = (error: unknown): boolean =>
    mentions(error, 'UNIQUE constraint failed');

/** Whether a write failed because other rows still refer to this one. */
export const isForeignKeyViolation = (error: unknown): boolean =>
    mentions(error, 'FOREIGN KEY constraint failed');
