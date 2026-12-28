// What the landing page shows: some of the demo's own places, so trying it
// finds them again (apps/api/src/demo/content.ts, where the photos' sources
// are too).

const CAMPSITE = 'var(--category-orange)';
const HIKE = 'var(--category-green)';
const OVERLOOK = 'var(--category-blue)';
const SWIMMING_HOLE = 'var(--category-aqua)';

const photo = (name: string, size: 'display' | 'thumbnail') =>
    `/seed/demo/${name}/${size}.webp`;

const question = (
    what: string,
    answer: string,
    when: string,
    color: string,
    lat: number,
    lng: number,
    photoName: string,
) => ({
    what,
    answer,
    when,
    color,
    lat,
    lng,
    photo: photo(photoName, 'display'),
    thumbnail: photo(photoName, 'thumbnail'),
});

export type Question = ReturnType<typeof question>;

/** "Where was that …?", each answered by a photo and a pin. */
export const QUESTIONS: [Question, ...Question[]] = [
    question(
        'campsite with the palm trees',
        'Garden Key, Dry Tortugas',
        'Camped February 20, 2025',
        CAMPSITE,
        24.6282,
        -82.8728,
        'garden-key',
    ),
    question(
        'swimming hole downtown',
        'Barton Springs, Austin',
        'Swam April 18, 2026',
        SWIMMING_HOLE,
        30.2638,
        -97.7701,
        'barton-springs',
    ),
    question(
        'mountain at sunrise',
        'Oxbow Bend, Grand Teton',
        'Visited October 2, 2025',
        OVERLOOK,
        43.866,
        -110.5506,
        'oxbow-bend',
    ),
    question(
        'camp in the boulders',
        'Jumbo Rocks, Joshua Tree',
        'Camped March 14, 2026',
        CAMPSITE,
        33.9917,
        -116.0642,
        'jumbo-rocks',
    ),
];

type MapPlace = { lat: number; lng: number; color: string; friend?: true };

const at =
    (color: string, friend?: true) =>
    ([lat, lng]: [number, number]): MapPlace => ({ lat, lng, color, friend });

/** The demo's places, and its friends' (all but the one in Alaska). */
export const MAP_PLACES: MapPlace[] = [
    ...(
        [
            [33.9917, -116.0642],
            [37.7461, -105.5069],
            [24.6282, -82.8728],
            [38.205, -75.153],
        ] as [number, number][]
    ).map(at(CAMPSITE)),
    ...(
        [
            [38.5518, -78.3142],
            [46.8036, -121.7297],
            [37.2693, -112.9479],
            [44.3337, -68.1881],
        ] as [number, number][]
    ).map(at(HIKE)),
    ...(
        [
            [36.044, -111.8262],
            [43.866, -110.5506],
            [37.7156, -119.6769],
            [42.9458, -122.1687],
        ] as [number, number][]
    ).map(at(OVERLOOK)),
    ...(
        [
            [30.2638, -97.7701],
            [36.0403, -93.3461],
            [44.1607, -114.9085],
        ] as [number, number][]
    ).map(at(SWIMMING_HOLE)),
    ...(
        [
            [29.2708, -103.272],
            [51.3279, -116.1807],
        ] as [number, number][]
    ).map(at('var(--avatar-pine)', true)),
    ...([[44.593, -104.7037]] as [number, number][]).map(
        at('var(--avatar-rust)', true),
    ),
];

/** Notes from the demo's Jumbo Rocks. */
export const NOTES = [
    'Colder at night than I expected in March. Pack the warm sleeping bag next time.',
    'Bring all your water: there’s none here.',
];
export const NOTES_DATE = 'March 14, 2026';
export const NOTES_PHOTO = photo('jumbo-rocks', 'display');

/** The demo's friends, by their ids there, which pick their colors. */
export const FRIENDS = [
    {
        id: '01a2b6ca-70b8-7201-bca1-5ccb50048a92',
        name: 'Sam Rivera',
        access: 'Can see it, with your notes',
        ticked: true,
    },
    {
        id: '01a2b6ca-70b9-70af-8a37-5d5767136a18',
        name: 'Priya Shah',
        access: 'Can see it',
        ticked: true,
    },
    {
        id: '01a2b6ca-70b9-70af-8a37-732d41415f70',
        name: 'Theo Lindgren',
        access: 'Can’t see it',
        ticked: false,
    },
];
