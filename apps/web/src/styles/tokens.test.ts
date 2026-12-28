import { expect, test } from 'vitest';
import { AVATAR_COLORS } from '../avatar/person';
import css from './tokens.css?raw';

const [lightCss = '', darkCss = ''] = css.split(
    '@media (prefers-color-scheme: dark)',
);

const tokensIn = (text: string) =>
    new Map(
        [...text.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(
            ([, name = '', value = '']) => [name, value.trim()],
        ),
    );

const light = tokensIn(lightCss);
const modes = {
    light,
    // Dark mode replaces some of light mode's tokens and keeps the rest.
    dark: new Map([...light, ...tokensIn(darkCss)]),
};

const hexOf = (tokens: Map<string, string>, name: string): string => {
    const value = tokens.get(name);
    if (value === undefined) throw new Error(`No token --${name}`);
    const other = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
    return other === undefined ? value : hexOf(tokens, other);
};

/** WCAG relative luminance of a #rrggbb color. */
const luminance = (hex: string): number => {
    const channel = (at: number) => {
        const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
        return value <= 0.04045
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};

const contrast = (one: string, other: string): number => {
    const [dark = 0, bright = 0] = [luminance(one), luminance(other)].sort(
        (a, b) => a - b,
    );
    return (bright + 0.05) / (dark + 0.05);
};

const backgrounds = ['color-bg', 'color-surface', 'color-well'];
const on = (names: string[], behind: string[]) =>
    names.flatMap((name) => behind.map((back) => [name, back] as const));

const TEXT = [
    ...on(
        ['color-text', 'color-text-muted', 'color-link', 'color-danger'],
        backgrounds,
    ),
    ...on(['color-text', 'color-text-muted', 'color-link'], ['color-info-bg']),
    ...on(['color-text', 'color-danger'], ['color-danger-bg']),
    ...on(['color-text', 'color-success'], ['color-success-bg']),
    ['color-on-panel', 'color-panel'],
    ['color-on-primary', 'color-primary'],
    ['color-on-primary', 'color-primary-hover'],
    ['color-on-danger', 'color-danger'],
    ['color-on-accent', 'color-accent'],
    ...on(
        ['color-on-avatar'],
        AVATAR_COLORS.map((name) => `avatar-${name}`),
    ),
] as const;

const SHAPES = on(['color-border', 'color-focus'], backgrounds);

const cases = (['light', 'dark'] as const).flatMap((mode) => [
    ...TEXT.map(([front, back]) => ({ mode, front, back, least: 4.5 })),
    ...SHAPES.map(([front, back]) => ({ mode, front, back, least: 3 })),
]);

test.each(cases)(
    '$mode mode: $front on $back has at least $least:1 contrast',
    ({ mode, front, back, least }) => {
        const tokens = modes[mode];
        expect(
            contrast(hexOf(tokens, front), hexOf(tokens, back)),
        ).toBeGreaterThanOrEqual(least);
    },
);
