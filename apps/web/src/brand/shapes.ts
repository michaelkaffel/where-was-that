// The logo's shapes, defined once (DESIGN.md, Brand kit): the Logo component
// draws them in the app, and scripts/brand.ts makes the files in docs/brand
// and the icons in public from them. Keep this file free of imports.

export const BRAND_COLORS = {
    pine: '#16323e',
    white: '#ffffff',
    sunset: '#eb8942',
    sunsetLight: '#f39a55',
} as const;

/** The sunset pin: the sky fills the pin, and the peaks stand in front. */
export const PIN = {
    viewBox: '11 6 78 111',
    outline:
        'M50 117C50 117 11 79 11 45A39 39 0 1 1 89 45C89 79 50 117 50 117Z',
    peaks: 'M-6 76L20 50L31 60L52 28L64 45L70 40L106 78V130H-6Z',
    /** Fewer, larger peaks, for icons as small as 16 px. */
    smallPeaks: 'M-10 92L24 56L34 65L56 30L106 88V130H-10Z',
    /** The line of clear space between the peaks and the sky. */
    gap: 5,
    smallGap: 8,
} as const;

/** The badge, for larger spots: the same peaks, a sun and a river in a ring. */
export const BADGE = {
    viewBox: '2 2 116 116',
    ring: { cx: 60, cy: 60, r: 58 },
    scene: { cx: 60, cy: 60, r: 50 },
    sky: 'M0 0V90L24 66L37 78L62 40L77 60L84 54L120 93V0Z',
    sun: { cx: 66, cy: 50, r: 26 },
    river: 'M62 72C92 78 82 84 62 90C38 97 42 106 48 124H84C80 108 66 102 82 95C108 84 94 73 62 72Z',
} as const;
