// For apps/web's type check too: it reaches this file by import, and a
// declaration file can't be imported.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./wasm.d.ts" />
import decodeJpeg, { init as initDecoder } from '@jsquash/jpeg/decode.js';
import decoderWasm from '@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm';
import encodeWebp, { init as initEncoder } from '@jsquash/webp/encode.js';
import encoderWasm from '@jsquash/webp/codec/enc/webp_enc_simd.wasm';

// Safari can't make WebP, so iPhones upload JPEGs, and the API converts them
// before storing them (DESIGN.md, Image optimization). The codecs are
// Squoosh's, compiled to WebAssembly.

const QUALITY = 80;

/**
 * A codec's `init`, with the argument its types leave out: Workers can't
 * compile WebAssembly from bytes, so the compiled module is passed in.
 */
type Init = (module: WebAssembly.Module) => Promise<unknown>;

let ready: Promise<unknown> | undefined;

/** Starts both codecs once per isolate, on the first JPEG. */
const start = () =>
    (ready ??= Promise.all([
        (initDecoder as Init)(decoderWasm),
        (initEncoder as Init)(encoderWasm),
    ]));

/**
 * A JPEG's width and height from its header, or null if it has none. Read
 * before decoding, since a small file can claim a size that would use up the
 * Worker's memory.
 */
export const jpegSize = (
    bytes: ArrayBuffer,
): { width: number; height: number } | null => {
    const view = new DataView(bytes);
    let at = 2;
    while (at + 9 <= view.byteLength) {
        if (view.getUint8(at) !== 0xff) return null;
        const marker = view.getUint8(at + 1);
        // The frame headers: C0 to CF, but for three that are tables.
        if (
            marker >= 0xc0 &&
            marker <= 0xcf &&
            ![0xc4, 0xc8, 0xcc].includes(marker)
        ) {
            return {
                height: view.getUint16(at + 5),
                width: view.getUint16(at + 7),
            };
        }
        // Skips the segment, whose length counts itself but not its marker.
        at += 2 + view.getUint16(at + 2);
    }
    return null;
};

export const jpegToWebp = async (jpeg: ArrayBuffer): Promise<ArrayBuffer> => {
    await start();
    return encodeWebp(await decodeJpeg(jpeg), { quality: QUALITY });
};
