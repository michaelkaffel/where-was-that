import type { Flavor } from '@protomaps/basemaps';

// The basemap in the brand's colors (DESIGN.md, Brand kit): river water, pine
// labels and quiet green land, so the pins are the brightest thing on it.
// Here rather than in tokens.css, since MapLibre can't read CSS variables.

export type ColorScheme = 'light' | 'dark';

type Palette = {
    land: string;
    /** Forests, parks and brush. */
    green: string;
    water: string;
    sand: string;
    ice: string;
    /** Towns, and the grounds of schools, hospitals and airports. */
    town: string;
    building: string;
    /** The line around roads and what's behind labels. */
    halo: string;
    trail: string;
    street: string;
    road: string;
    highway: string;
    rail: string;
    border: string;
    /** Town names. */
    label: string;
    /** Every other name on land. */
    labelMuted: string;
    waterLabel: string;
    /** Parks, peaks and beaches. */
    natureLabel: string;
    /** From far out, where the land shows its cover instead. */
    landcover: NonNullable<Flavor['landcover']>;
};

const PALETTES: Record<ColorScheme, Palette> = {
    light: {
        land: '#f4f6f3',
        green: '#d3e4d2',
        water: '#a5cfd9',
        sand: '#f0efe4',
        ice: '#ffffff',
        town: '#e9edeb',
        building: '#dbe2e1',
        halo: '#f4f6f3',
        trail: '#8a9c8e',
        street: '#ccd6d6',
        road: '#bdcacb',
        highway: '#a6b8bb',
        rail: '#a9b8bb',
        border: '#9fb0b3',
        label: '#35505b',
        labelMuted: '#475e67',
        waterLabel: '#2b5a66',
        natureLabel: '#2c5f48',
        landcover: {
            grassland: '#e6eee2',
            barren: '#eeeadd',
            urban_area: '#e2e6e4',
            farmland: '#e9eee0',
            glacier: '#ffffff',
            scrub: '#e8ebdc',
            forest: '#cfe2cf',
        },
    },
    dark: {
        land: '#1b3440',
        green: '#224243',
        water: '#0f3a4a',
        sand: '#203944',
        ice: '#2a4754',
        town: '#203a46',
        building: '#294552',
        halo: '#1b3440',
        trail: '#6f8d86',
        street: '#2c4a57',
        road: '#375764',
        highway: '#456673',
        rail: '#42606c',
        border: '#4c6974',
        label: '#c3d4d9',
        labelMuted: '#a3b9c1',
        waterLabel: '#9cc4cd',
        natureLabel: '#9fd6b6',
        landcover: {
            grassland: '#1e3a42',
            barren: '#263b42',
            urban_area: '#28404a',
            farmland: '#1f3a40',
            glacier: '#2a4754',
            scrub: '#223c42',
            forest: '#1f4644',
        },
    },
};

/** The brand's colors, by the names Protomaps gives everything it draws. */
export const mapColors = (scheme: ColorScheme): Flavor => {
    const c = PALETTES[scheme];
    return {
        background: c.water,
        water: c.water,
        earth: c.land,
        landcover: c.landcover,
        park_a: c.green,
        park_b: c.green,
        wood_a: c.green,
        wood_b: c.green,
        scrub_a: c.green,
        scrub_b: c.green,
        zoo: c.green,
        sand: c.sand,
        beach: c.sand,
        glacier: c.ice,
        hospital: c.town,
        industrial: c.town,
        school: c.town,
        pedestrian: c.town,
        aerodrome: c.town,
        military: c.town,
        buildings: c.building,
        pier: c.street,
        runway: c.road,

        other: c.trail,
        minor_service: c.street,
        minor_a: c.street,
        minor_b: c.street,
        link: c.road,
        major: c.road,
        highway: c.highway,
        minor_service_casing: c.halo,
        minor_casing: c.halo,
        link_casing: c.halo,
        major_casing_early: c.halo,
        major_casing_late: c.halo,
        highway_casing_early: c.halo,
        highway_casing_late: c.halo,

        bridges_other: c.trail,
        bridges_minor: c.street,
        bridges_link: c.road,
        bridges_major: c.road,
        bridges_highway: c.highway,
        bridges_other_casing: c.halo,
        bridges_minor_casing: c.halo,
        bridges_link_casing: c.halo,
        bridges_major_casing: c.halo,
        bridges_highway_casing: c.halo,

        tunnel_other: c.street,
        tunnel_minor: c.street,
        tunnel_link: c.street,
        tunnel_major: c.street,
        tunnel_highway: c.road,
        tunnel_other_casing: c.halo,
        tunnel_minor_casing: c.halo,
        tunnel_link_casing: c.halo,
        tunnel_major_casing: c.halo,
        tunnel_highway_casing: c.halo,

        railway: c.rail,
        boundaries: c.border,

        city_label: c.label,
        city_label_halo: c.halo,
        state_label: c.labelMuted,
        state_label_halo: c.halo,
        country_label: c.labelMuted,
        subplace_label: c.labelMuted,
        subplace_label_halo: c.halo,
        roads_label_minor: c.labelMuted,
        roads_label_minor_halo: c.halo,
        roads_label_major: c.labelMuted,
        roads_label_major_halo: c.halo,
        address_label: c.labelMuted,
        address_label_halo: c.halo,
        ocean_label: c.waterLabel,
        // Names of landmarks, by the names of the library's own colors. Its
        // icons are pictures, and keep theirs.
        pois: {
            green: c.natureLabel,
            blue: c.labelMuted,
            lapis: c.labelMuted,
            pink: c.labelMuted,
            red: c.labelMuted,
            slategray: c.labelMuted,
            tangerine: c.labelMuted,
            turquoise: c.labelMuted,
        },
    };
};
