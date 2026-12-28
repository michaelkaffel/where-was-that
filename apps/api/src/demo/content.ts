import {
    categoryNameSchema,
    calendarDateSchema,
    noteBodySchema,
} from '@wwt/shared';
import * as z from 'zod';
import { type SeedAccount, seedPlaceSchema } from '../seed/content';

// What a demo account starts with (DESIGN.md, Demo mode). The people, dates
// and notes are made up; the places are real. The rules for ids and photos
// are in ../seed/content.ts.

/**
 * The demo's friends, each sharing their places. One set of accounts serves
 * every demo, seeded on deploy like the welcome friend.
 */
export const demoFriends: SeedAccount[] = [
    {
        id: '01a2b6ca-70b8-7201-bca1-5ccb50048a92',
        email: 'sam.demo@where-was-that.invalid',
        displayName: 'Sam Rivera',
        username: 'sam.demo',
        avatarKey: null,
        places: [
            {
                id: '01a2b6ca-70b9-70af-8a37-4f3bdd9965ad',
                category: 'Hikes',
                title: 'Lost Mine Trail, Big Bend',
                description:
                    'A climb through the Chisos Mountains to a rocky ridge in Big Bend National Park, Texas.',
                lat: 29.2708,
                lng: -103.272,
                visitedOn: '2026-02-08',
                // Yinan Chen, public domain:
                // https://commons.wikimedia.org/wiki/File:Gfp-texas-big-bend-national-park-rock-outcropping-at-the-peak.jpg
                imageKey: 'seed/demo/lost-mine-trail',
                notes: [
                    {
                        id: '01a2b6ca-70b9-70af-8a37-519f959b2ae9',
                        body: 'The parking lot is tiny, so start early. Bring more water than you think you need.',
                        writtenOn: '2026-02-08',
                    },
                ],
            },
            {
                id: '01a2b6ca-70b9-70af-8a37-54521b774018',
                category: 'Overlooks',
                title: 'Sunrise Point, Bryce Canyon',
                description:
                    'Looking over the orange hoodoos of the main amphitheater. Bryce Canyon National Park, Utah.',
                lat: 37.631,
                lng: -112.1644,
                visitedOn: '2025-10-18',
                // Unknown author, public domain:
                // https://commons.wikimedia.org/wiki/File:Scenic_Byway_12_-_A_Magnificent_View_from_Sunrise_Point_in_Bryce_Canyon_-_NARA_-_7721795.jpg
                imageKey: 'seed/demo/sunrise-point',
                notes: [
                    {
                        id: '01a2b6ca-70b9-70af-8a37-59c76d7a914e',
                        body: 'Walk the rim to Sunset Point afterward. It’s easy, and the view keeps changing.',
                        writtenOn: '2025-10-18',
                    },
                ],
            },
        ],
    },
    {
        id: '01a2b6ca-70b9-70af-8a37-5d5767136a18',
        email: 'priya.demo@where-was-that.invalid',
        displayName: 'Priya Shah',
        username: 'priya.demo',
        avatarKey: null,
        places: [
            {
                id: '01a2b6ca-70b9-70af-8a37-6107f874dc3f',
                category: 'Overlooks',
                title: 'Moraine Lake, Banff',
                description:
                    'The lake below the Valley of the Ten Peaks, in Banff National Park, Alberta.',
                lat: 51.3279,
                lng: -116.1807,
                visitedOn: '2025-07-05',
                // Gorgo, public domain:
                // https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg
                imageKey: 'seed/demo/moraine-lake',
                notes: [
                    {
                        id: '01a2b6ca-70b9-70af-8a37-64e334cccd41',
                        body: 'You can’t drive yourself here. Book a Parks Canada shuttle, and go early.',
                        writtenOn: '2025-07-05',
                    },
                ],
            },
            {
                id: '01a2b6ca-70b9-70af-8a37-6a3827d484bd',
                category: 'Hikes',
                title: 'Delicate Arch Trail, Arches',
                description:
                    'Slickrock and red cliffs on the way to Utah’s most famous arch. Arches National Park.',
                lat: 38.7436,
                lng: -109.4993,
                visitedOn: '2025-04-11',
                // Arches National Park from Moab, Utah, public domain:
                // https://commons.wikimedia.org/wiki/File:Trail_to_Delicate_Arch_(51203268893).jpg
                imageKey: 'seed/demo/delicate-arch-trail',
                notes: [
                    {
                        id: '01a2b6ca-70b9-70af-8a37-6d1d192d9c44',
                        body: 'No shade at all. We went up for sunset and walked down with headlamps.',
                        writtenOn: '2025-04-11',
                    },
                ],
            },
        ],
    },
    {
        id: '01a2b6ca-70b9-70af-8a37-732d41415f70',
        email: 'theo.demo@where-was-that.invalid',
        displayName: 'Theo Lindgren',
        username: 'theo.demo',
        avatarKey: null,
        places: [
            {
                id: '01a2b6ca-70b9-70af-8a37-77ddab5ae9c4',
                category: 'Campsites',
                title: 'Wonder Lake, Denali',
                description:
                    'A tent campground near the end of the Denali park road, facing the mountain. Alaska.',
                lat: 63.4539,
                lng: -150.8628,
                visitedOn: '2019-07-13',
                // NPS Photo / Emily Mesner, public domain:
                // https://commons.wikimedia.org/wiki/File:Midnight_Sun_Wonder_Lake_(cfe79313-570d-47a6-8423-dd82a397f20d).JPG
                imageKey: 'seed/demo/wonder-lake',
                notes: [
                    {
                        id: '01a2b6ca-70b9-70af-8a37-7a8a40bc222e',
                        body: 'Bring a head net for the mosquitoes. Check that the park road is open this far before planning a trip.',
                        writtenOn: '2019-07-13',
                    },
                ],
            },
            {
                id: '01a2b6ca-70b9-70af-8a37-7f4466a4077b',
                category: 'Hikes',
                title: 'Red Beds Trail, Devils Tower',
                description:
                    'A loop through red rock, meadow and pines around the base of Devils Tower, Wyoming.',
                lat: 44.593,
                lng: -104.7037,
                visitedOn: '2025-06-21',
                // DimiTalen, CC0:
                // https://commons.wikimedia.org/wiki/File:Grassland_and_pine_forest_along_Red_Beds_Trail,_Devils_Tower_National_Monument,_2009.jpg
                imageKey: 'seed/demo/red-beds-trail',
                notes: [
                    {
                        id: '01a2b6ca-70b9-70af-8a37-831bb1721f91',
                        body: 'Prairie dogs on the drive in. Take the loop slowly: the tower looks different from every side.',
                        writtenOn: '2025-06-21',
                    },
                ],
            },
        ],
    },
];

/** Who the demo's pending friend request is from. */
export const demoRequester: SeedAccount = {
    id: '01a2b6ca-70b9-70af-8a37-84363c63e037',
    email: 'jordan.demo@where-was-that.invalid',
    displayName: 'Jordan Blake',
    username: 'jordan.demo',
    avatarKey: null,
    places: [],
};

/** Every account demos share, to seed. */
export const demoAccounts: SeedAccount[] = [...demoFriends, demoRequester];

/** Added to the default categories. */
export const DEMO_CATEGORY = categoryNameSchema.parse('Swimming Holes');

/** The visitor's own places: each demo gets its own rows, with new ids. */
export const demoPlaceSchema = seedPlaceSchema
    .omit({ id: true, notes: true })
    .extend({
        isFavorite: z.boolean(),
        notes: z.array(
            z.object({ body: noteBodySchema, writtenOn: calendarDateSchema }),
        ),
    });

export type DemoPlace = z.infer<typeof demoPlaceSchema>;

export const demoPlaces: DemoPlace[] = [
    {
        category: 'Campsites',
        title: 'Jumbo Rocks, Joshua Tree',
        description:
            'Campsites tucked between giant granite boulders in Joshua Tree National Park, California.',
        lat: 33.9917,
        lng: -116.0642,
        visitedOn: '2026-03-14',
        // Joshua Tree National Park, public domain:
        // https://commons.wikimedia.org/wiki/File:Jumbo_Rocks_Campsite_(26418406409).jpg
        imageKey: 'seed/demo/jumbo-rocks',
        isFavorite: true,
        notes: [
            {
                body: 'Sunset from the rocks behind camp was the best part of the trip. Bring all your water: there’s none here.',
                writtenOn: '2026-03-14',
            },
            {
                body: 'Colder at night than I expected in March. Pack the warm sleeping bag next time.',
                writtenOn: '2026-03-14',
            },
        ],
    },
    {
        category: 'Campsites',
        title: 'Piñon Flats, Great Sand Dunes',
        description:
            'Tent sites among the pines, with the dunes and the Sangre de Cristo Mountains right behind. Great Sand Dunes National Park, Colorado.',
        lat: 37.7461,
        lng: -105.5069,
        visitedOn: '2025-06-07',
        // Great Sand Dunes National Park and Preserve, public domain:
        // https://commons.wikimedia.org/wiki/File:Pinon_Flats_Campground_(54430255086).jpg
        imageKey: 'seed/demo/pinon-flats',
        isFavorite: false,
        notes: [
            {
                body: 'Medano Creek was running, and half the campground was wading in it. Hike the dunes early: the sand gets hot by midday.',
                writtenOn: '2025-06-07',
            },
        ],
    },
    {
        category: 'Campsites',
        title: 'Garden Key, Dry Tortugas',
        description:
            'Camping under the palms beside Fort Jefferson, on an island 70 miles west of Key West, Florida.',
        lat: 24.6282,
        lng: -82.8728,
        visitedOn: '2025-02-20',
        // drytortugasnps, public domain:
        // https://commons.wikimedia.org/wiki/File:Campsite_beside_Fort_Jefferson_(50953372408).jpg
        imageKey: 'seed/demo/garden-key',
        isFavorite: true,
        notes: [
            {
                body: 'Book the ferry months ahead. The campsites themselves are first come, first served.',
                writtenOn: '2025-02-20',
            },
            {
                body: 'Bring everything, including water. Once the day visitors leave, it’s just you, the fort and the stars.',
                writtenOn: '2025-02-20',
            },
        ],
    },
    {
        category: 'Campsites',
        title: 'Oceanside, Assateague Island',
        description:
            'Walk-in tent sites just behind the dunes on the Maryland side of Assateague Island National Seashore.',
        lat: 38.205,
        lng: -75.153,
        visitedOn: '2024-09-21',
        // NPS photo, public domain:
        // https://commons.wikimedia.org/wiki/File:Oceanside_Walk_In_campsite_(2962c308-155d-451f-679f-4267a80e8724).jpg
        imageKey: 'seed/demo/assateague',
        isFavorite: false,
        notes: [
            {
                body: 'Bring long sand stakes for the wind. Wild horses came through in the morning, so keep food locked up.',
                writtenOn: '2024-09-21',
            },
        ],
    },
    {
        category: 'Hikes',
        title: 'Old Rag, Shenandoah',
        description:
            'A rock scramble to an open granite summit in Shenandoah National Park, Virginia.',
        lat: 38.5518,
        lng: -78.3142,
        visitedOn: '2025-05-17',
        // ShenandoahNPS, public domain:
        // https://commons.wikimedia.org/wiki/File:Old_Rag_Mountain_Summit_(55343361865).jpg
        imageKey: 'seed/demo/old-rag',
        isFavorite: false,
        notes: [
            {
                body: 'You need a day-use ticket from March through November, on top of the park fee. Wear shoes that grip, and leave the poles at home.',
                writtenOn: '2025-05-17',
            },
        ],
    },
    {
        category: 'Hikes',
        title: 'Skyline Trail, Mount Rainier',
        description:
            'A 5.5-mile loop from Paradise up to Panorama Point, with 1,700 feet of climbing. Mount Rainier National Park, Washington.',
        lat: 46.8036,
        lng: -121.7297,
        visitedOn: '2025-09-27',
        // Steve Redman (MORA), public domain:
        // https://commons.wikimedia.org/wiki/File:Skyline_trail_going_up_to_Panoram_Pt,_through_trees_and_fall_color._(dbddff471df44b1a95e16a7831b731a9).JPG
        imageKey: 'seed/demo/skyline-trail',
        isFavorite: true,
        notes: [
            {
                body: 'Went for the fall color and got it. Go clockwise, and save lunch for Panorama Point.',
                writtenOn: '2025-09-27',
            },
        ],
    },
    {
        category: 'Hikes',
        title: 'Angels Landing, Zion',
        description:
            'A narrow ridge with chains to hold on to, high above Zion Canyon in Utah.',
        lat: 37.2693,
        lng: -112.9479,
        visitedOn: '2024-10-12',
        // Fineas Anton fineas_anton, CC0:
        // https://commons.wikimedia.org/wiki/File:Angels_Landing,_United_States_(Unsplash_D6odQjxbAjA).jpg
        imageKey: 'seed/demo/angels-landing',
        isFavorite: false,
        notes: [
            {
                body: 'Permits for the chains are by lottery, and you can enter the day before. No luck? Scout Lookout doesn’t need one, and the view is still great.',
                writtenOn: '2024-10-12',
            },
        ],
    },
    {
        category: 'Hikes',
        title: 'The Beehive, Acadia',
        description:
            'A short, steep climb up iron rungs to a view over Sand Beach. Acadia National Park, Maine.',
        lat: 44.3337,
        lng: -68.1881,
        visitedOn: '2024-08-10',
        // Victoria Stauffenberg, public domain:
        // https://commons.wikimedia.org/wiki/File:Sand_Beach_(5a3d4bed-4517-4d69-a82d-27d6f34b213f).jpg
        imageKey: 'seed/demo/beehive',
        isFavorite: false,
        notes: [
            {
                body: 'Not for anyone nervous about heights. Go up the rungs and come down the back way, by the Bowl.',
                writtenOn: '2024-08-10',
            },
        ],
    },
    {
        category: 'Overlooks',
        title: 'Desert View, Grand Canyon',
        description:
            'Mary Colter’s stone watchtower on the South Rim, at the east end of Grand Canyon National Park, Arizona.',
        lat: 36.044,
        lng: -111.8262,
        visitedOn: '2024-10-15',
        // NPS Photo by Michael Quinn, public domain:
        // https://commons.wikimedia.org/wiki/File:Grand-canyon-watchtower-D4325.JPG
        imageKey: 'seed/demo/desert-view',
        isFavorite: false,
        notes: [
            {
                body: 'Quieter than the village, and you can see the Colorado River from here. Climb the tower if it’s open.',
                writtenOn: '2024-10-15',
            },
        ],
    },
    {
        category: 'Overlooks',
        title: 'Oxbow Bend, Grand Teton',
        description:
            'A slow bend in the Snake River that mirrors Mount Moran. Grand Teton National Park, Wyoming.',
        lat: 43.866,
        lng: -110.5506,
        visitedOn: '2025-10-02',
        // GrandTetonNPS, public domain:
        // https://commons.wikimedia.org/wiki/File:Oxbow_Bend_(48915786766).jpg
        imageKey: 'seed/demo/oxbow-bend',
        isFavorite: true,
        notes: [
            {
                body: 'Be here before sunrise. The water is stillest then, and the light on Mount Moran only lasts a few minutes.',
                writtenOn: '2025-10-02',
            },
        ],
    },
    {
        category: 'Overlooks',
        title: 'Tunnel View, Yosemite',
        description:
            'El Capitan, Half Dome and Bridalveil Fall in one view. Yosemite National Park, California.',
        lat: 37.7156,
        lng: -119.6769,
        visitedOn: '2026-05-09',
        // Fredrick Kearney Jr fredasem, CC0:
        // https://commons.wikimedia.org/wiki/File:Yosemite_National_Park,_United_States_(Unsplash_wezvLAEWSRc).jpg
        imageKey: 'seed/demo/tunnel-view',
        isFavorite: false,
        notes: [
            {
                body: 'Come back after a storm, when the clouds are clearing out of the valley.',
                writtenOn: '2026-05-09',
            },
        ],
    },
    {
        category: 'Overlooks',
        title: 'Watchman Overlook, Crater Lake',
        description:
            'Looking down on Wizard Island from the west rim of Crater Lake National Park, Oregon.',
        lat: 42.9458,
        lng: -122.1687,
        visitedOn: '2025-08-23',
        // A. E. Crane, U.S. Department of Transportation, public domain:
        // https://commons.wikimedia.org/wiki/File:Volcanic_Legacy_Scenic_Byway_-_Watchman_Overlook_at_Crater_Lake_-_NARA_-_7722670.jpg
        imageKey: 'seed/demo/watchman-overlook',
        isFavorite: false,
        notes: [
            {
                body: 'The blue doesn’t look real. Rim Drive closes for the snow, so check it’s open before you go.',
                writtenOn: '2025-08-23',
            },
        ],
    },
    {
        category: 'Swimming Holes',
        title: 'Barton Springs, Austin',
        description:
            'A three-acre, spring-fed pool in Zilker Park, Austin, Texas. It stays around 68 to 70 degrees all year.',
        lat: 30.2638,
        lng: -97.7701,
        visitedOn: '2026-04-18',
        // Downtown Austin, public domain:
        // https://commons.wikimedia.org/wiki/File:360_Barton_Springs_5July08_(9).JPG
        imageKey: 'seed/demo/barton-springs',
        isFavorite: false,
        notes: [
            {
                body: 'Feels freezing for a minute, then perfect. Check the hours first: it closes for cleaning.',
                writtenOn: '2026-04-18',
            },
        ],
    },
    {
        category: 'Swimming Holes',
        title: 'Steel Creek, Buffalo River',
        description:
            'A gravel bar and clear water under tall bluffs on the Buffalo National River, Arkansas.',
        lat: 36.0403,
        lng: -93.3461,
        visitedOn: '2025-07-12',
        // Brandonrush, CC0:
        // https://commons.wikimedia.org/wiki/File:Buffalo_River_at_Steel_Creek_Campground_001.jpg
        imageKey: 'seed/demo/steel-creek',
        isFavorite: true,
        notes: [
            {
                body: 'Low and slow in July, good for wading. Water shoes help on the gravel. Check the river level after rain.',
                writtenOn: '2025-07-12',
            },
        ],
    },
    {
        category: 'Swimming Holes',
        title: 'Little Redfish Lake, Sawtooths',
        description:
            'A small, clear lake with a view of the Sawtooth Mountains, near Stanley, Idaho.',
        lat: 44.1607,
        lng: -114.9085,
        visitedOn: '2025-08-16',
        // Intermountain Forest Service, USDA Region 4 Photog, public domain:
        // https://commons.wikimedia.org/wiki/File:20190811-FS-Sawtooth_NF-NL-Little_Redfish_Lake-01_(48937209543).jpg
        imageKey: 'seed/demo/little-redfish-lake',
        isFavorite: false,
        notes: [
            {
                body: 'Cold, even in August. Much quieter than the big lake up the road.',
                writtenOn: '2025-08-16',
            },
        ],
    },
];
