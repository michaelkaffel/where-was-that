// Makes the logo files in docs/brand and the icons in public from the shapes
// in src/brand/shapes.ts (docs/brand/README.md). Run it after changing them,
// and commit what it writes: `pnpm --filter @wwt/web brand`.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { BADGE, BRAND_COLORS, PIN } from '../src/brand/shapes.ts';

const { pine, white, sunset, sunsetLight } = BRAND_COLORS;

type Colors = { mark: string; sun: string };

const VERSIONS: Record<string, Colors> = {
    '': { mark: pine, sun: sunset },
    '-on-dark': { mark: white, sun: sunsetLight },
    '-one-color': { mark: pine, sun: pine },
};

const svg = (viewBox: string, body: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>\n`;

const circle = ({ cx, cy, r }: { cx: number; cy: number; r: number }) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}"`;

const pinBody = ({ mark, sun }: Colors, small = false) => {
    const peaks = small ? PIN.smallPeaks : PIN.peaks;
    const gap = small ? PIN.smallGap : PIN.gap;
    return (
        `<clipPath id="pin"><path d="${PIN.outline}"/></clipPath>` +
        `<mask id="gap" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="120"><rect width="100" height="120" fill="#fff"/><path d="${peaks}" fill="none" stroke="#000" stroke-width="${gap}" stroke-linejoin="round"/></mask>` +
        `<g clip-path="url(#pin)"><g mask="url(#gap)"><rect width="100" height="120" fill="${sun}"/><path d="${peaks}" fill="${mark}"/></g></g>`
    );
};

/** The ring and the land are one shape with the sky and river cut out. */
const badgeBody = ({ mark, sun }: Colors) => {
    // The sun reaches just under the peaks, so no seam shows. In one color it
    // stops short of them instead, or the two would merge.
    const edge =
        mark === sun
            ? 'stroke="#000" stroke-width="5"'
            : 'stroke="#fff" stroke-width="2"';
    return (
        `<clipPath id="scene">${circle(BADGE.scene)}/></clipPath>` +
        `<mask id="land" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120"><rect width="120" height="120" fill="#fff"/><g clip-path="url(#scene)"><path d="${BADGE.sky}"/><path d="${BADGE.river}"/></g></mask>` +
        `<mask id="sky" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120"><path d="${BADGE.sky}" fill="#fff" ${edge}/></mask>` +
        `<g clip-path="url(#scene)">${circle(BADGE.sun)} fill="${sun}" mask="url(#sky)"/></g>` +
        `${circle(BADGE.ring)} fill="${mark}" mask="url(#land)"/>`
    );
};

/** For a browser tab: a white edge keeps the pine peaks clear of a dark one. */
const favicon = svg(
    '-12 0 124 124',
    `<path d="${PIN.outline}" fill="${white}" stroke="${white}" stroke-width="10" stroke-linejoin="round"/>` +
        pinBody({ mark: pine, sun: sunset }, true),
);

/** An app icon: the pin on pine, `height` percent of the square. */
const tile = (height: number, radius: number) => {
    const scale = height / 111;
    return svg(
        '0 0 100 100',
        `<rect width="100" height="100" rx="${radius}" fill="${pine}"/>` +
            `<g transform="translate(${50 - 50 * scale} ${50 - 61.5 * scale}) scale(${scale})">` +
            `${pinBody({ mark: white, sun: sunsetLight })}</g>`,
    );
};

/** An .ico file holding one PNG. */
const ico = (png: Buffer, size: number) => {
    const header = Buffer.alloc(22);
    header.writeUInt16LE(1, 2); // An icon,
    header.writeUInt16LE(1, 4); // with one image:
    header.writeUInt8(size, 6);
    header.writeUInt8(size, 7);
    header.writeUInt16LE(1, 10); // color planes,
    header.writeUInt16LE(32, 12); // bits per pixel,
    header.writeUInt32LE(png.length, 14);
    header.writeUInt32LE(header.length, 18); // and where it starts.
    return Buffer.concat([header, png]);
};

const root = (path: string) => resolve(import.meta.dirname, '..', path);

const browser = await chromium.launch();
const page = await browser.newPage();
const png = async (source: string, size: number) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
        `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${source}`,
    );
    return page.screenshot({ omitBackground: true });
};

await mkdir(root('../../docs/brand'), { recursive: true });
await mkdir(root('public/icons'), { recursive: true });

for (const [suffix, colors] of Object.entries(VERSIONS)) {
    await writeFile(
        root(`../../docs/brand/pin${suffix}.svg`),
        svg(PIN.viewBox, pinBody(colors)),
    );
    await writeFile(
        root(`../../docs/brand/badge${suffix}.svg`),
        svg(BADGE.viewBox, badgeBody(colors)),
    );
}
await writeFile(root('public/favicon.svg'), favicon);
await writeFile(root('public/favicon.ico'), ico(await png(favicon, 32), 32));
for (const [name, source, size] of [
    ['apple-touch-icon', tile(68, 0), 180],
    ['icon-192', tile(70, 22), 192],
    ['icon-512', tile(70, 22), 512],
    // Phones may crop this one to a circle 80% as wide.
    ['icon-maskable-512', tile(56, 0), 512],
] as const) {
    await writeFile(root(`public/icons/${name}.png`), await png(source, size));
}
await browser.close();
