import { describe, expect, it } from 'vitest';
import { contrast } from '../test/contrast';
import { mapColors } from './colors';
import { mapStyle, TRAIL_LAYERS, TRAIL_WIDTH } from './style';

describe.each(['light', 'dark'] as const)('the %s map', (scheme) => {
    const colors = mapColors(scheme);

    it.each([
        'city_label',
        'state_label',
        'country_label',
        'subplace_label',
        'roads_label_minor',
        'roads_label_major',
        'address_label',
    ] as const)('has a %s that can be read on any land', (label) => {
        const land = [
            colors.earth,
            colors.park_a,
            colors.sand,
            colors.school,
            colors.buildings,
            ...Object.values<string>({ ...colors.landcover }),
        ];
        for (const color of land) {
            expect(contrast(colors[label], color)).toBeGreaterThanOrEqual(4.5);
        }
    });

    it('has water names that can be read', () => {
        expect(
            contrast(colors.ocean_label, colors.water),
        ).toBeGreaterThanOrEqual(4.5);
    });

    it('has names of parks and peaks that can be read', () => {
        for (const color of [colors.earth, colors.park_a, colors.sand]) {
            expect(
                contrast(colors.pois?.green ?? '', color),
            ).toBeGreaterThanOrEqual(4.5);
        }
    });

    it('draws trails wider than the library does', () => {
        const widths = mapStyle(scheme).layers.flatMap((layer) =>
            layer.type === 'line' && TRAIL_LAYERS.includes(layer.id)
                ? [layer.paint?.['line-width']]
                : [],
        );
        expect(widths).toEqual([TRAIL_WIDTH, TRAIL_WIDTH]);
    });
});
