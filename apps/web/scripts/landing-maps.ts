// Makes the landing page's map pictures (src/landing/maps.ts) from the app's
// own map style, with tiles from staging, since a local copy holds only a
// sample. Run it after changing the map's colors, and commit what it writes:
// `pnpm --filter @wwt/web landing-maps`.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import {
    type MapPicture,
    NORTH_AMERICA,
    PORT_ANGELES,
} from '../src/landing/maps.ts';

const TILES = 'https://beta.where-was-that.com';
const root = resolve(import.meta.dirname, '..');

const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    server: {
        port: 5198,
        strictPort: true,
        proxy: { '/api/map': { target: TILES, changeOrigin: true } },
    },
});
await server.listen();
const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

const draw = async (
    { center, zoom, width, height }: MapPicture,
    scheme: 'light' | 'dark',
) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.route('**/blank', (route) =>
        route.fulfill({
            contentType: 'text/html',
            body: '<body style="margin:0"><div id="map" style="position:fixed;inset:0"></div>',
        }),
    );
    await page.goto('http://localhost:5198/blank');
    // As text: it runs in the page, on modules Vite serves there.
    await page.evaluate(`(async () => {
        const { Map, setWorkerUrl } = await import('/@id/maplibre-gl');
        const worker = await import('/@id/maplibre-gl/dist/maplibre-gl-worker.mjs?url');
        const { mapStyle } = await import('/src/map/style.ts');
        setWorkerUrl(worker.default);
        const map = new Map({
            container: 'map',
            style: mapStyle('${scheme}'),
            center: [${center.lng}, ${center.lat}],
            zoom: ${zoom},
            interactive: false,
            attributionControl: false,
            fadeDuration: 0,
        });
        await new Promise((done) => map.once('idle', done));
    })()`);
    const png = (await page.screenshot()).toString('base64');
    // Playwright can't save WebP, but the browser can.
    const webp = await page.evaluate<string>(`(async () => {
        const image = new Image();
        image.src = 'data:image/png;base64,${png}';
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = ${width};
        canvas.height = ${height};
        canvas.getContext('2d').drawImage(image, 0, 0);
        return canvas.toDataURL('image/webp', 0.8).split(',')[1];
    })()`);
    await page.close();
    return Buffer.from(webp, 'base64');
};

const folder = resolve(root, 'public/landing');
await mkdir(folder, { recursive: true });
for (const [name, picture, scheme] of [
    ['north-america-light', NORTH_AMERICA, 'light'],
    ['north-america-dark', NORTH_AMERICA, 'dark'],
    // Beside the pine section, which is dark in both modes.
    ['port-angeles', PORT_ANGELES, 'dark'],
] as const) {
    await writeFile(
        resolve(folder, `${name}.webp`),
        await draw(picture, scheme),
    );
}
await browser.close();
await server.close();
