// The pins' shapes, for the map and for pictures of it. The tip is at the
// bottom center of the view box.

export const PIN_VIEW_BOX = '-1 -1 26 38';

/** A teardrop, and for friends' places a square with a point. */
export const OWN_SHAPE =
    'M12 0C5.4 0 0 5.4 0 12c0 9 12 24 12 24s12-15 12-24C24 5.4 18.6 0 12 0z';
export const FRIEND_SHAPE =
    'M4 0h16a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4h-3l-5 12-5-12H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z';
/** In a friend's: a head, and shoulders. */
export const HEAD = { cx: 12, cy: 8, r: 3.5 };
export const SHOULDERS = 'M5.5 19c0-4 2.9-6 6.5-6s6.5 2 6.5 6z';
/** In the user's own. */
export const DOT = { cx: 12, cy: 12, r: 4 };
