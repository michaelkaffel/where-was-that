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

describe('avatar colors', () => {
    // Their contrast with the initials is checked in styles/tokens.test.ts.
    it('are all defined', () => {
        const names = [...css.matchAll(/--avatar-([a-z]+):/g)];
        expect(names.map(([, name]) => name)).toEqual([...AVATAR_COLORS]);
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
