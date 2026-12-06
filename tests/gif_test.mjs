// Tests for the GIF encoder, using an independent decoder written here:
//   node tests/gif_test.mjs
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { encodeGif } = await import(pathToFileURL(path.join(root, "tools", "gif.mjs")).href);

// A minimal decoder for what the encoder writes: one global table, no interlace.
function decode(bytes) {
  let p = 0;
  const u8 = () => bytes[p++];
  const u16 = () => { const v = bytes[p] | (bytes[p + 1] << 8); p += 2; return v; };
  const sig = String.fromCharCode(...bytes.slice(0, 6));
  p = 6;
  const width = u16();
  const height = u16();
  const flags = u8();
  p += 2;
  const table = [];
  const n = 1 << ((flags & 7) + 1);
  for (let i = 0; i < n; i++) table.push([u8(), u8(), u8()]);
  const frames = [];
  const delays = [];
  let loop = false;
  for (;;) {
    const b = u8();
    if (b === 0x3b) break;
    if (b === 0x21) {
      const label = u8();
      if (label === 0xf9) { u8(); u8(); delays.push(u16()); u8(); u8(); continue; }
      if (label === 0xff) loop = true;
      for (let len = u8(); len; len = u8()) p += len;
      continue;
    }
    assert.equal(b, 0x2c, "image descriptor");
    p += 8;
    u8();
    const minSize = u8();
    const data = [];
    for (let len = u8(); len; len = u8()) { data.push(...bytes.slice(p, p + len)); p += len; }
    frames.push(lzwDecode(data, minSize, width * height).map((i) => table[i]));
  }
  return { sig, width, height, table, frames, delays, loop };
}

function lzwDecode(data, minSize, total) {
  const clear = 1 << minSize;
  const eoi = clear + 1;
  let size = minSize + 1;
  let dict = [];
  const reset = () => { dict = []; for (let i = 0; i < clear; i++) dict[i] = [i]; dict[clear] = []; dict[eoi] = []; size = minSize + 1; };
  reset();
  const out = [];
  let acc = 0;
  let bits = 0;
  let pos = 0;
  let prev = null;
  while (out.length < total) {
    while (bits < size && pos < data.length) { acc |= data[pos++] << bits; bits += 8; }
    const code = acc & ((1 << size) - 1);
    acc >>>= size;
    bits -= size;
    if (code === clear) { reset(); prev = null; continue; }
    if (code === eoi) break;
    let entry;
    if (code < dict.length) entry = dict[code];
    else entry = [...prev, prev[0]];
    out.push(...entry);
    if (prev) dict.push([...prev, entry[0]]);
    prev = entry;
    if (dict.length === 1 << size && size < 12) size++;
  }
  return out;
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// 1. A few flat colours survive almost exactly; header, size, frame count, delay and loop are right.
{
  const w = 8, h = 6;
  const colours = [[0, 0, 0], [255, 0, 0], [0, 200, 40], [250, 244, 214]];
  const frames = [0, 1, 2].map((f) => {
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) rgba.set([...colours[(i + f) % 4], 255], i * 4);
    return rgba;
  });
  const g = decode(encodeGif({ width: w, height: h, frames, delayMs: 100 }));
  assert.equal(g.sig, "GIF89a");
  assert.equal(g.width, w);
  assert.equal(g.height, h);
  assert.equal(g.frames.length, 3);
  assert.deepEqual(g.delays, [10, 10, 10]);
  assert.equal(g.loop, true);
  frames.forEach((rgba, f) => g.frames[f].forEach((c, i) => {
    assert.ok(dist(c, [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]) <= 12, `frame ${f} pixel ${i}`);
  }));
}

// 2. A busy picture (forces the dictionary to fill and reset) decodes to near the original.
{
  const w = 200, h = 200;
  let seed = 12345;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = Math.floor(i / w);
    rgba.set([x + rnd() * 20, y + rnd() * 20, (x + y) / 2 + rnd() * 20, 255], i * 4);
  }
  const g = decode(encodeGif({ width: w, height: h, frames: [rgba, rgba], delayMs: 50 }));
  assert.equal(g.frames.length, 2);
  assert.ok(g.table.length <= 256);
  let worst = 0;
  let total = 0;
  g.frames[0].forEach((c, i) => {
    const d = dist(c, [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]);
    worst = Math.max(worst, d);
    total += d;
  });
  assert.ok(total / (w * h) < 14, `mean colour error ${(total / (w * h)).toFixed(1)}`);
  assert.deepEqual(g.frames[0], g.frames[1], "same picture, same indices");
  assert.ok(worst < 80, `worst colour error ${worst.toFixed(0)}`);
}

console.log("gif test passed");
