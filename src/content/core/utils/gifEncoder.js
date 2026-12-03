// Minimal GIF89a encoder. The palette is built from the colours in the frames
// themselves (median cut), and pixels with low alpha use a reserved transparent index.

const TRANSPARENT_INDEX = 255;
const MAX_COLOURS = 255;

function collectColours(frames) {
    const counts = new Map();
    for (const frame of frames) {
        const { rgba } = frame;
        for (let i = 0; i < rgba.length; i += 4) {
            if (rgba[i + 3] < 128) continue;
            const key = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2];
            counts.set(key, (counts.get(key) || 0) + 1);
        }
    }
    return [...counts].map(([key, count]) => ({
        r: (key >> 16) & 255,
        g: (key >> 8) & 255,
        b: key & 255,
        count,
    }));
}

function channelRange(box, channel) {
    let low = 255;
    let high = 0;
    for (const colour of box) {
        if (colour[channel] < low) low = colour[channel];
        if (colour[channel] > high) high = colour[channel];
    }
    return high - low;
}

function buildPalette(frames) {
    const colours = collectColours(frames);
    const boxes = colours.length ? [colours] : [];

    while (boxes.length < MAX_COLOURS) {
        let bestIndex = -1;
        let bestRange = 0;
        let bestChannel = 'r';
        boxes.forEach((box, i) => {
            if (box.length < 2) return;
            for (const channel of ['r', 'g', 'b']) {
                const range = channelRange(box, channel);
                if (range > bestRange) {
                    bestRange = range;
                    bestIndex = i;
                    bestChannel = channel;
                }
            }
        });
        if (bestIndex < 0) break;

        const box = boxes[bestIndex];
        box.sort((a, b) => a[bestChannel] - b[bestChannel]);
        const total = box.reduce((sum, c) => sum + c.count, 0);
        let running = 0;
        let cut = 1;
        for (let i = 0; i < box.length - 1; i++) {
            running += box[i].count;
            if (running >= total / 2) {
                cut = i + 1;
                break;
            }
        }
        boxes.splice(bestIndex, 1, box.slice(0, cut), box.slice(cut));
    }

    const palette = new Uint8Array(256 * 3);
    boxes.forEach((box, i) => {
        const total = box.reduce((sum, c) => sum + c.count, 0);
        let r = 0;
        let g = 0;
        let b = 0;
        for (const c of box) {
            r += c.r * c.count;
            g += c.g * c.count;
            b += c.b * c.count;
        }
        palette[i * 3] = Math.round(r / total);
        palette[i * 3 + 1] = Math.round(g / total);
        palette[i * 3 + 2] = Math.round(b / total);
    });
    return { palette, size: boxes.length };
}

function makeNearestFinder(palette, size) {
    const cache = new Map();
    return (r, g, b) => {
        const key = (r << 16) | (g << 8) | b;
        const cached = cache.get(key);
        if (cached !== undefined) return cached;
        let best = 0;
        let bestDistance = Infinity;
        for (let i = 0; i < size; i++) {
            const dr = r - palette[i * 3];
            const dg = g - palette[i * 3 + 1];
            const db = b - palette[i * 3 + 2];
            const distance = dr * dr + dg * dg + db * db;
            if (distance < bestDistance) {
                bestDistance = distance;
                best = i;
            }
        }
        cache.set(key, best);
        return best;
    };
}

function quantise(rgba, findNearest) {
    const indices = new Uint8Array(rgba.length / 4);
    for (let p = 0, i = 0; p < indices.length; p++, i += 4) {
        indices[p] = rgba[i + 3] < 128
            ? TRANSPARENT_INDEX
            : findNearest(rgba[i], rgba[i + 1], rgba[i + 2]);
    }
    return indices;
}

function lzwEncode(indices, minCodeSize = 8) {
    const clearCode = 1 << minCodeSize;
    const endCode = clearCode + 1;
    const out = [];
    let bitBuffer = 0;
    let bitCount = 0;
    let codeSize = minCodeSize + 1;
    let dict = new Map();
    let nextCode = endCode + 1;

    const emit = (code) => {
        bitBuffer |= code << bitCount;
        bitCount += codeSize;
        while (bitCount >= 8) {
            out.push(bitBuffer & 0xff);
            bitBuffer >>>= 8;
            bitCount -= 8;
        }
    };

    emit(clearCode);
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
        const k = indices[i];
        const key = prefix * 256 + k;
        const found = dict.get(key);
        if (found !== undefined) {
            prefix = found;
            continue;
        }
        emit(prefix);
        if (nextCode < 4096) {
            dict.set(key, nextCode++);
            if (nextCode > 1 << codeSize && codeSize < 12) codeSize++;
        } else {
            emit(clearCode);
            dict = new Map();
            nextCode = endCode + 1;
            codeSize = minCodeSize + 1;
        }
        prefix = k;
    }
    emit(prefix);
    emit(endCode);
    if (bitCount > 0) out.push(bitBuffer & 0xff);
    return out;
}

function pushSubBlocks(bytes, target) {
    for (let i = 0; i < bytes.length; i += 255) {
        const chunk = bytes.slice(i, i + 255);
        target.push(chunk.length, ...chunk);
    }
    target.push(0);
}

// frames: [{ width, height, rgba: Uint8ClampedArray (RGBA, all frames same size), delayMs }]
// Each frame gets its own palette, so a frame with 255 or fewer colours keeps every colour.
export function encodeGif(frames) {
    const { width, height } = frames[0];
    const bytes = [];
    const pushShort = (v) => bytes.push(v & 0xff, (v >> 8) & 0xff);

    bytes.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61); // GIF89a
    pushShort(width);
    pushShort(height);
    bytes.push(0x70, 0x00, 0x00); // no global palette, background 0, aspect 0

    // Loop forever (NETSCAPE2.0 extension).
    bytes.push(0x21, 0xff, 0x0b);
    bytes.push(...Array.from("NETSCAPE2.0", (c) => c.charCodeAt(0)));
    bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

    for (const frame of frames) {
        const { palette, size } = buildPalette([frame]);
        const findNearest = makeNearestFinder(palette, size);
        const delay = Math.max(1, Math.round(frame.delayMs / 10));

        // Graphic control: restore to background between frames, transparency on.
        bytes.push(0x21, 0xf9, 0x04, 0x09);
        pushShort(delay);
        bytes.push(TRANSPARENT_INDEX, 0x00);

        bytes.push(0x2c);
        pushShort(0);
        pushShort(0);
        pushShort(frame.width);
        pushShort(frame.height);
        bytes.push(0x87); // local palette present, 256 entries, not interlaced
        bytes.push(...palette);

        bytes.push(8); // LZW minimum code size
        pushSubBlocks(lzwEncode(quantise(frame.rgba, findNearest)), bytes);
    }

    bytes.push(0x3b);
    return new Uint8Array(bytes);
}
