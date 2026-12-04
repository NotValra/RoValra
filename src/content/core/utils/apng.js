// Minimal APNG (animated PNG) encoder. Every frame is full size RGBA, drawn with SOURCE
// blending and no disposal, so each frame replaces the one before it.

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

function u32(v) {
    return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
}

function u16(v) {
    return [(v >>> 8) & 255, v & 255];
}

function concat(arrays) {
    const total = arrays.reduce((sum, a) => sum + a.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const a of arrays) {
        out.set(a, offset);
        offset += a.length;
    }
    return out;
}

function chunk(type, data) {
    const body = concat([Uint8Array.from(type, (c) => c.charCodeAt(0)), data]);
    return concat([Uint8Array.from(u32(data.length)), body, Uint8Array.from(u32(crc32(body)))]);
}

// zlib-wrapped deflate, which is what PNG image data needs.
async function deflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Each scanline starts with filter type 0 (none).
function scanlines(rgba, width, height) {
    const stride = width * 4;
    const raw = new Uint8Array((stride + 1) * height);
    for (let y = 0; y < height; y++) {
        raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
    }
    return raw;
}

// frames: [{ width, height, rgba: Uint8ClampedArray (RGBA), delayMs }], all the same size.
export async function encodeApng(frames) {
    const { width, height } = frames[0];
    const parts = [
        Uint8Array.from(SIGNATURE),
        chunk('IHDR', Uint8Array.from([...u32(width), ...u32(height), 8, 6, 0, 0, 0])),
        chunk('acTL', Uint8Array.from([...u32(frames.length), ...u32(0)])), // 0 plays = loop forever
    ];

    let sequence = 0;
    for (let i = 0; i < frames.length; i++) {
        const frame = frames[i];
        const delay = Math.min(65535, Math.max(10, Math.round(frame.delayMs)));
        const frameSequence = sequence++;
        parts.push(
            chunk(
                'fcTL',
                Uint8Array.from([
                    ...u32(frameSequence),
                    ...u32(frame.width),
                    ...u32(frame.height),
                    ...u32(0),
                    ...u32(0),
                    ...u16(delay),
                    ...u16(1000), // delay is in milliseconds
                    0, // dispose: none
                    0, // blend: source
                ]),
            ),
        );

        const compressed = await deflate(scanlines(frame.rgba, frame.width, frame.height));
        if (i === 0) {
            parts.push(chunk('IDAT', compressed));
        } else {
            parts.push(chunk('fdAT', concat([Uint8Array.from(u32(sequence++)), compressed])));
        }
    }

    parts.push(chunk('IEND', new Uint8Array(0)));
    return concat(parts);
}
