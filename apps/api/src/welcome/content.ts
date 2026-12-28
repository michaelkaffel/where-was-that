import { WELCOME_FRIEND_ID } from '../db/system-ids';
import type { SeedAccount } from '../seed/content';

// What the welcome friend is called and shares (DESIGN.md, Friends and
// sharing). The rules for ids and photos are in ../seed/content.ts.

export const welcomeFriend: SeedAccount = {
    id: WELCOME_FRIEND_ID,
    email: 'welcome@where-was-that.invalid',
    displayName: 'Michael',
    username: 'wherewasthat',
    // Michael's own photo, with his dog.
    avatarKey: 'seed/welcome/michael',
    places: [
        {
            id: '01a2b625-40b2-7597-afde-c686becb9dec',
            category: 'Overlooks',
            title: 'Cataloochee Overlook, Great Smoky Mountains',
            description:
                'A quiet pull-off with a split-rail fence and layers of green ridges, on the road down into Cataloochee Valley. On the North Carolina side of Great Smoky Mountains National Park.',
            lat: 35.6395,
            lng: -83.0611,
            visitedOn: '2025-10-04',
            // Victoria Stauffenberg, public domain:
            // https://commons.wikimedia.org/wiki/File:Great_Smoky_Mountains_National_Park_(6f10cd42-afba-4d0a-a68b-8f6fb0aeea30).jpg
            imageKey: 'seed/welcome/cataloochee-overlook',
            notes: [
                {
                    id: '01a2b625-40b5-7816-ab5f-5b5bd4ac6a2d',
                    body: 'The road in is narrow, winding gravel, so take it slowly. Keep going down to the valley, where elk often graze in the open fields. Check the park’s road closures before you set out.',
                    writtenOn: '2025-10-04',
                },
            ],
        },
        {
            id: '01a2b625-40b7-741a-a17f-fb809311ecfc',
            category: 'Hikes',
            title: 'Hurricane Hill, Olympic',
            description:
                'A paved trail along an open ridge to a wide view of the Olympic Mountains. In Olympic National Park, Washington: about 3.2 miles round trip, with 700 feet of climbing.',
            lat: 47.9766,
            lng: -123.5178,
            visitedOn: '2025-07-19',
            // Olympic National Park, public domain:
            // https://commons.wikimedia.org/wiki/File:Hurricane_hill_trail_hiking_alpine_c_bubar_july_2014_(17276879566).jpg
            imageKey: 'seed/welcome/hurricane-hill',
            notes: [
                {
                    id: '01a2b625-40ba-7427-ad93-8766e6aa4b89',
                    body: 'The trailhead is at the end of the road, past the Hurricane Ridge Visitor Center. There’s little shelter on the ridge, so bring a layer even in summer.',
                    writtenOn: '2025-07-19',
                },
            ],
        },
        {
            id: '01a2b625-40bc-7f30-a707-c2c040a50513',
            category: 'Campsites',
            title: 'Madison Campground, Yellowstone',
            description:
                'Sites among the pines at 6,800 feet, near where the Gibbon and Firehole rivers join to form the Madison. In Yellowstone National Park, Wyoming, about 16 miles north of Old Faithful.',
            lat: 44.6444,
            lng: -110.8661,
            visitedOn: '2025-09-20',
            // NPS / Jacob W. Frank, public domain:
            // https://commons.wikimedia.org/wiki/File:Evening_stroll_near_Madison_Campground_(35351181140).jpg
            imageKey: 'seed/welcome/madison-campground',
            notes: [
                {
                    id: '01a2b625-40bf-7288-a370-732b2ab6dd0f',
                    body: 'In September and October you can often hear elk bugling from camp. Nights get cold at this height, and sites fill up, so reserve early.',
                    writtenOn: '2025-09-20',
                },
            ],
        },
    ],
};
