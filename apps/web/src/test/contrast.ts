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

/** WCAG's contrast ratio between two #rrggbb colors, from 1 to 21. */
export const contrast = (one: string, other: string): number => {
    const [dark = 0, bright = 0] = [luminance(one), luminance(other)].sort(
        (a, b) => a - b,
    );
    return (bright + 0.05) / (dark + 0.05);
};
