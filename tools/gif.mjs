// A small animated-GIF encoder for the README recording (slice 5). Pure
// JavaScript, no dependencies, so it runs in the browser pane and in Node.
//
//   const bytes = encodeGif({ width, height, frames: [rgbaUint8Array, ...], delayMs: 100 });
//
// One palette of up to 256 colours is chosen for the whole animation by
// median cut, then each frame is mapped to it. Quality is modest by design:
// it is a recording of a screen drawing, not a master.

export function buildPalette(frames, maxColors = 256) {
  // Sample pixels from every frame at full 8-bit precision: the room is mostly
  // near-black, and coarser buckets would leave a few steps across the whole
  // dark gradient of the glow.
  const counts = new Map();
  for (const rgba of frames) {
    for (let i = 0; i < rgba.length; i += 4 * 3) {
      const key = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2];
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  const entries = [...counts].map(([key, n]) => ({ r: (key >> 16) & 255, g: (key >> 8) & 255, b: key & 255, n }));
  let boxes = [entries];
  while (boxes.length < maxColors) {
    // Split the box with the most pixels that can still be split.
    let best = -1;
    let bestN = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      const n = box.reduce((s, e) => s + e.n, 0);
      if (n > bestN) { bestN = n; best = i; }
    });
    if (best < 0) break;
    const box = boxes[best];
    const range = (c) => {
      let lo = 255;
      let hi = 0;
      for (const e of box) { if (e[c] < lo) lo = e[c]; if (e[c] > hi) hi = e[c]; }
      return hi - lo;
    };
    const channel = ["r", "g", "b"].reduce((a, c) => (range(c) > range(a) ? c : a), "r");
    box.sort((x, y) => x[channel] - y[channel]);
    const half = box.reduce((s, e) => s + e.n, 0) / 2;
    let acc = 0;
    let cut = 1;
    for (let i = 0; i < box.length - 1; i++) {
      acc += box[i].n;
      cut = i + 1;
      if (acc >= half) break;
    }
    boxes.splice(best, 1, box.slice(0, cut), box.slice(cut));
  }
  return boxes.map((box) => {
    const n = box.reduce((s, e) => s + e.n, 0);
    const avg = (c) => Math.round(box.reduce((s, e) => s + e[c] * e.n, 0) / n);
    return [avg("r"), avg("g"), avg("b")];
  });
}

function nearest(palette, cache, r, g, b) {
  const key = (r << 16) | (g << 8) | b;
  let hit = cache.get(key);
  if (hit === undefined) {
    let bestD = Infinity;
    hit = 0;
    for (let i = 0; i < palette.length; i++) {
      const dr = palette[i][0] - r;
      const dg = palette[i][1] - g;
      const db = palette[i][2] - b;
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) { bestD = d; hit = i; }
    }
    cache.set(key, hit);
  }
  return hit;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// Variable-width LZW as GIF wants it.
function lzw(indices, minCodeSize) {
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  const out = [];
  let cur = 0;
  let bits = 0;
  const emit = (code, size) => {
    cur |= code << bits;
    bits += size;
    while (bits >= 8) { out.push(cur & 255); cur >>= 8; bits -= 8; }
  };
  let size = minCodeSize + 1;
  let next = eoi + 1;
  let dict = new Map();
  emit(clear, size);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = prefix * 256 + k; // prefix < 4096, k < 256
    const hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix, size);
    if (next < 4096) {
      dict.set(key, next++);
      if (next - 1 === 1 << size && size < 12) size++;
    } else {
      emit(clear, size);
      dict = new Map();
      size = minCodeSize + 1;
      next = eoi + 1;
    }
    prefix = k;
  }
  emit(prefix, size);
  emit(eoi, size);
  if (bits > 0) out.push(cur & 255);
  return out;
}

/** Encode RGBA frames (all width x height) as a looping GIF89a. */
export function encodeGif({ width, height, frames, delayMs = 100, maxColors = 256, dither = 2 }) {
  const palette = buildPalette(frames, maxColors);
  let tableBits = 1;
  while (1 << tableBits < palette.length) tableBits++;
  const bytes = [];
  const w16 = (n) => bytes.push(n & 255, (n >> 8) & 255);
  for (const ch of "GIF89a") bytes.push(ch.charCodeAt(0));
  w16(width);
  w16(height);
  bytes.push(0x80 | 0x70 | (tableBits - 1), 0, 0); // global table, 8-bit colour, no background
  for (let i = 0; i < 1 << tableBits; i++) bytes.push(...(palette[i] || [0, 0, 0]));
  bytes.push(0x21, 0xff, 0x0b);
  for (const ch of "NETSCAPE2.0") bytes.push(ch.charCodeAt(0));
  bytes.push(3, 1, 0, 0, 0); // loop forever
  const cache = new Map();
  const minCodeSize = Math.max(2, tableBits);
  for (const rgba of frames) {
    bytes.push(0x21, 0xf9, 4, 0, 0, 0, 0, 0); // graphic control, replaced below
    const gc = bytes.length - 5;
    const delay = Math.max(2, Math.round(delayMs / 10));
    bytes[gc + 1] = delay & 255;
    bytes[gc + 2] = (delay >> 8) & 255;
    bytes.push(0x2c, 0, 0, 0, 0);
    w16(width);
    w16(height);
    bytes.push(0, minCodeSize);
    const indices = new Uint8Array(width * height);
    for (let i = 0; i < indices.length; i++) {
      // A fixed 4x4 ordered dither of about two levels, so smooth ramps
      // alternate between neighbouring palette colours instead of banding, and
      // still pictures do not flicker between frames.
      const d = dither ? (BAYER[(Math.floor(i / width) & 3) * 4 + ((i % width) & 3)] - 7.5) * (dither / 7.5) : 0;
      const q = (v) => Math.min(255, Math.max(0, Math.round(v + d)));
      indices[i] = nearest(palette, cache, q(rgba[i * 4]), q(rgba[i * 4 + 1]), q(rgba[i * 4 + 2]));
    }
    const data = lzw(indices, minCodeSize);
    for (let i = 0; i < data.length; i += 255) {
      const chunk = data.slice(i, i + 255);
      bytes.push(chunk.length, ...chunk);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return Uint8Array.from(bytes);
}
