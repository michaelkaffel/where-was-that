import { newId } from '@wwt/shared';
import { describe, expect, it } from 'vitest';
import css from '../styles/tokens.css?raw';
import { AVATAR_COLORS, avatarColor, initials } from './person';

describe('initials', () => {
    it.each([
        ['Sam Walker', 'SW'],
        ['  ana  maría de la Cruz ', 'AC'],
        ['sam', 'S'],
        ['élodie', 'É'],
        ['🏕️ Camper', '🏕C'],
        ['', ''],
    ])('of %j are %j', (name, expected) => {
        expect(initials(name)).toBe(expected);
    });
});

/** WCAG relative luminance of a hex color. */
const luminance = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
        const value = parseInt(hex.slice(at, at + 2), 16) / 255;
        return value <= 0.04045
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('avatar colors', () => {
    it('are all defined, and dark enough for cream initials', () => {
        const cream = /--cream: (#[0-9a-f]{6});/.exec(css)?.[1] ?? '';
        const shades = [...css.matchAll(/--avatar-([a-z]+): (#[0-9a-f]{6});/g)];
        expect(shades.map(([, name]) => name)).toEqual([...AVATAR_COLORS]);
        for (const [, name, hex = ''] of shades) {
            const contrast =
                (luminance(cream) + 0.05) / (luminance(hex) + 0.05);
            expect(contrast, name).toBeGreaterThan(4.5);
        }
    });

    it('stay the same for a user, and vary between users', () => {
        const id = newId();
        expect(avatarColor(id)).toBe(avatarColor(id));
        const used = new Set(
            Array.from({ length: 200 }, () => avatarColor(newId())),
        );
        expect(used.size).toBe(AVATAR_COLORS.length);
    });
});
