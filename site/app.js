import { loadEngine } from "./engine.js";
import { DIAL_RENDERERS, dialGeometry, drawDial } from "./dial.js";
import { formatHour, hourOfAngle } from "./draw.js";
import { DEFAULTS, RENDERERS, glowAt } from "./moon.js";
import { UNITS, advance, prefersReducedMotion, step } from "./playback.js";
import { LAYOUT_DEFAULTS, SCENE_WIDTH, layout } from "./scene.js";
import { checkZone, fromMs, localFields, offsetAt, zonedToCore } from "./tz.js";

const GREENWICH = { lat: "51.48", lon: "0.00", zone: "Europe/London" };
const STORAGE_KEY = "moonclock.location";
const $ = (id) => document.getElementById(id);

let engine = null;
let moonMap = null;      // grey surface map, once loaded
let lastState = null;    // latest clock state, so settings can redraw the scene
let lastLat = 0;
let frame = 0;
let currentMs = null;   // the instant shown, in UTC milliseconds
let playing = false;
let playRaf = 0;
let lastTs = 0;
let moonCache = { key: "", image: null }; // the moon and its glow, redrawn only when they change

const renderer = RENDERERS[0];
const dialRenderer = DIAL_RENDERERS[0];
const PIECE_DEFAULTS = { ...LAYOUT_DEFAULTS, markGlow: 0.45 };
const SETTINGS = [
  // input id, parameter, output id, decimals
  ["edge", "edge", "edge-out", 3],
  ["reach", "glowReach", "reach-out", 2],
  ["strength", "glowStrength", "strength-out", 2],
  ["newglow", "newMoonGlow", "newglow-out", 2],
  ["contrast", "contrast", "contrast-out", 2],
];
const PIECE = [
  ["scale", "moonScale", "scale-out", 2],
  ["gap", "gap", "gap-out", 2],
  ["markglow", "markGlow", "markglow-out", 2],
];

function pieceParams() {
  const p = { ...PIECE_DEFAULTS };
  for (const [id, key] of PIECE) p[key] = Number($(id).value);
  return p;
}

function moonParams(L) {
  const p = { ...DEFAULTS, mirror: lastLat < 0 };
  for (const [id, key] of SETTINGS) p[key] = Number($(id).value);
  const psi = $("phase-own").checked ? Number($("phase").value) : lastState.phase_angle;
  p.psi = Math.round(psi * 10) / 10; // a tenth of a degree is invisible and lets playback reuse the picture
  p.cx = L.moon.cx;
  p.cy = L.moon.cy;
  p.radius = L.moon.radius;
  return p;
}

function drawSceneNow() {
  frame = 0;
  if (!lastState) return;
  const canvas = $("scene");
  const piece = pieceParams();
  const L = layout(SCENE_WIDTH, piece);
  if (canvas.height !== L.height) canvas.height = L.height;
  const ctx = canvas.getContext("2d");
  const mp = moonParams(L);

  // The moon and the glow on the wall: only when something about them changed.
  const key = JSON.stringify([mp, L.width, L.height, Boolean(moonMap)]);
  const t0 = performance.now();
  if (key !== moonCache.key) {
    const image = ctx.createImageData(L.width, L.height);
    renderer.render(image.data, L.width, L.height, mp, moonMap);
    moonCache = { key, image };
    canvas.dataset.moonMs = (performance.now() - t0).toFixed(1);
  }
  ctx.putImageData(moonCache.image, 0, 0);

  // The dial, lit by that same glow, redrawn on every change.
  const t1 = performance.now();
  const geo = dialGeometry(lastState, L.dial.cx, L.dial.cy, L.dial.radius);
  drawDial(ctx, geo, { light: (x, y) => glowAt(x, y, L.moon, mp), markGlow: piece.markGlow });
  canvas.dataset.dialMs = (performance.now() - t1).toFixed(1);

  for (const [id, , out, d] of [...SETTINGS, ...PIECE]) $(out).textContent = Number($(id).value).toFixed(d);
  $("tod-out").textContent = $("time").value;
  $("phase-out").textContent = `${Number($("phase").value).toFixed(0)}°`;
}

function drawScene() {
  if (!frame) frame = requestAnimationFrame(drawSceneNow); // coalesce slider drags
}

async function loadMoonMap() {
  const response = await fetch(new URL("moon-map.jpg", import.meta.url));
  const bitmap = await createImageBitmap(await response.blob());
  const c = document.createElement("canvas");
  c.width = bitmap.width;
  c.height = bitmap.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
  const data = new Uint8Array(c.width * c.height);
  for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4]; // greyscale: red is enough
  return { width: c.width, height: c.height, data };
}

function showError(message) {
  const box = $("error");
  box.textContent = message;
  box.hidden = !message;
  if (message) console.error(message);
}

function savedLocation() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...GREENWICH, ...JSON.parse(raw) } : GREENWICH;
  } catch {
    return GREENWICH; // storage blocked or corrupt: fall back quietly
  }
}

function saveLocation(loc) {
  try {
    if (loc.lat === GREENWICH.lat && loc.lon === GREENWICH.lon && loc.zone === GREENWICH.zone) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
    }
  } catch {
    /* kept for this visit only */
  }
}

function setLocation(loc) {
  $("lat").value = loc.lat;
  $("lon").value = loc.lon;
  $("zone").value = loc.zone;
}

function setNow() {
  const zone = $("zone").value;
  let f;
  try {
    f = localFields(Date.now(), zone);
  } catch {
    f = localFields(Date.now(), GREENWICH.zone);
  }
  const p = (n, w = 2) => String(n).padStart(w, "0");
  $("date").value = `${p(f.year, 4)}-${p(f.month)}-${p(f.day)}`;
  $("time").value = `${p(f.hour)}:${p(f.minute)}`;
}

function phaseName(angle) {
  const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous",
    "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
  return names[Math.round(angle / 45) % 8];
}

function readInputs() {
  const [y, m, d] = $("date").value.split("-").map(Number);
  const [hh, mm] = $("time").value.split(":").map(Number);
  const lat = Number($("lat").value);
  const lon = Number($("lon").value);
  const zone = $("zone").value.trim();
  if (!y || Number.isNaN(hh)) throw new Error("Enter a date and a time.");
  if (!(lat >= -90 && lat <= 90)) throw new Error("Latitude must be between -90 and 90.");
  if (!(lon >= -180 && lon <= 180)) throw new Error("Longitude must be between -180 and 180.");
  try {
    checkZone(zone);
  } catch {
    throw new Error(`"${zone}" is not a time zone this browser knows (try Europe/London).`);
  }
  return { y, m, d, hh, mm, lat, lon, zone };
}

function row(dl, name, value) {
  const dt = document.createElement("dt");
  dt.textContent = name;
  const dd = document.createElement("dd");
  dd.textContent = value;
  dl.append(dt, dd);
}

const MS_PER_DAY = 86400000;
const J2000_DAYS_FROM_1970 = 10957;
const pad = (n, w = 2) => String(n).padStart(w, "0");

/** Put an instant into the date and time fields, in the chosen zone. */
function writeFields(ms, zone) {
  const f = localFields(ms, zone);
  $("date").value = `${pad(f.year, 4)}-${pad(f.month)}-${pad(f.day)}`;
  $("time").value = `${pad(f.hour)}:${pad(f.minute)}`;
  $("tod").value = f.hour * 60 + f.minute;
}

/**
 * Show the piece at one instant. With `ms` (playback and stepping) the instant
 * itself drives everything and the fields follow it; without, the fields are
 * read, so a typed date and time work as before. Returns false on bad input.
 */
function update(ms = null) {
  if (!engine) return false;
  try {
    let i;
    let t;
    if (ms === null) {
      i = readInputs();
      t = zonedToCore(i.y, i.m, i.d, i.hh, i.mm, i.zone);
      currentMs = (t.day + J2000_DAYS_FROM_1970) * MS_PER_DAY + t.sec * 1000;
      $("tod").value = i.hh * 60 + i.mm;
    } else {
      const zone = $("zone").value.trim();
      checkZone(zone);
      const lat = Number($("lat").value);
      const lon = Number($("lon").value);
      if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180)) throw new Error("Enter a valid latitude and longitude.");
      i = { lat, lon, zone };
      currentMs = ms;
      t = fromMs(ms, offsetAt(ms, zone));
      writeFields(ms, zone);
    }
    const st = engine.state(t.day, t.sec, i.lat, i.lon, t.offset);
    showError("");
    if (ms === null) saveLocation({ lat: $("lat").value, lon: $("lon").value, zone: i.zone });
    lastState = st;
    lastLat = i.lat;
    drawScene();
    const dl = $("state");
    dl.replaceChildren();
    const sign = t.offset < 0 ? "-" : "+";
    const off = Math.abs(t.offset);
    row(dl, "Local time", `${$("time").value} (UTC${sign}${String(Math.floor(off / 3600)).padStart(2, "0")}:${String(Math.floor((off % 3600) / 60)).padStart(2, "0")})`);
    if (st.kind === "normal") {
      const rise = hourOfAngle(st.sunrise);
      const set = hourOfAngle(st.sunset);
      row(dl, "Sunrise", formatHour(rise));
      row(dl, "Sunset", formatHour(set));
      const len = (((set - rise) % 24) + 24) % 24;
      row(dl, "Day length", `${Math.floor(len)} h ${String(Math.round((len % 1) * 60)).padStart(2, "0")} min`);
    } else {
      row(dl, "Sun", st.kind === "polar_day" ? "Does not set today (polar day)" : "Does not rise today (polar night)");
    }
    row(dl, "Moon", `${phaseName(st.phase_angle)}, ${(st.lit * 100).toFixed(0)}% lit`);
    row(dl, "Phase angle", `${st.phase_angle.toFixed(1)}° (0 new, 180 full)`);
    return true;
  } catch (err) {
    showError(err.message || String(err));
    return false;
  }
}

// Time travel (slice 5): one UTC instant that playback advances.
function unit() {
  return UNITS.find((u) => u.id === $("speed").value) || UNITS[0];
}

function setPlaying(on) {
  playing = on;
  $("play").textContent = on ? "Pause" : "Play";
  $("play").setAttribute("aria-pressed", String(on));
  $("state").setAttribute("aria-live", on ? "off" : "polite"); // do not announce every frame
  if (on) {
    $("travel-note").textContent = "";
    lastTs = 0;
    playRaf = requestAnimationFrame(playFrame);
  } else {
    cancelAnimationFrame(playRaf);
  }
}

function playFrame(now) {
  if (!playing) return;
  const dt = lastTs ? (now - lastTs) / 1000 : 0;
  lastTs = now;
  const next = advance(currentMs, dt, unit());
  if (!update(next.ms)) return setPlaying(false);
  if (next.atLimit) {
    setPlaying(false);
    $("travel-note").textContent = "Playback stops here: the astronomy is not claimed beyond 1950 to 2100.";
    return;
  }
  playRaf = requestAnimationFrame(playFrame);
}

function stepBy(direction) {
  setPlaying(false);
  if (currentMs === null) update();
  update(step(currentMs, unit(), direction));
}

function applyMotionPreference() {
  const reduced = prefersReducedMotion(window);
  $("play").disabled = reduced;
  $("motion-note").hidden = !reduced;
  if (reduced) setPlaying(false);
}

async function main() {
  const zones = $("zones");
  try {
    for (const z of Intl.supportedValuesOf("timeZone")) {
      const o = document.createElement("option");
      o.value = z;
      zones.append(o);
    }
  } catch {
    /* older browser: the field still accepts typed zones */
  }
  setLocation(savedLocation());
  setNow();
  for (const id of ["date", "time"]) $(id).addEventListener("input", () => { setPlaying(false); update(); });
  for (const id of ["lat", "lon", "zone"]) $(id).addEventListener("input", () => update());
  $("now").addEventListener("click", () => { setPlaying(false); setNow(); update(); });
  $("reset").addEventListener("click", () => { setLocation(GREENWICH); setPlaying(false); setNow(); update(); });

  for (const u of UNITS) {
    const o = document.createElement("option");
    o.value = u.id;
    o.textContent = u.label;
    $("speed").append(o);
  }
  $("play").addEventListener("click", () => {
    if (playing) return setPlaying(false);
    if (currentMs === null) update();
    setPlaying(true);
  });
  $("back").addEventListener("click", () => stepBy(-1));
  $("forward").addEventListener("click", () => stepBy(1));
  $("speed").addEventListener("change", () => {
    $("back").textContent = `◀ ${unit().stepLabel}`;
    $("forward").textContent = `${unit().stepLabel} ▶`;
  });
  $("speed").dispatchEvent(new Event("change"));
  $("tod").addEventListener("input", () => {
    setPlaying(false);
    const m = Number($("tod").value);
    $("time").value = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
    update();
  });
  const motion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  if (motion && motion.addEventListener) motion.addEventListener("change", applyMotionPreference);
  applyMotionPreference();

  $("mechanism").textContent = `${renderer.name}. ${renderer.mechanism} It idealises: ${renderer.idealises}`;
  $("dial-notes").textContent = `${dialRenderer.name}. ${dialRenderer.mechanism} It idealises: ${dialRenderer.idealises}`;
  for (const [id] of [...SETTINGS, ...PIECE]) $(id).addEventListener("input", drawScene);
  $("phase").addEventListener("input", () => { $("phase-own").checked = true; drawScene(); });
  $("phase-own").addEventListener("input", drawScene);
  $("settings-reset").addEventListener("click", () => {
    for (const [id, key] of SETTINGS) $(id).value = DEFAULTS[key];
    for (const [id, key] of PIECE) $(id).value = PIECE_DEFAULTS[key];
    $("phase-own").checked = false;
    drawScene();
  });
  loadMoonMap().then((m) => { moonMap = m; drawScene(); }).catch((err) => {
    console.error(err); // the moon still draws, without surface markings
  });

  const start = performance.now();
  const base = import.meta.url;
  const files = await (await fetch(new URL("py/files.json", base))).json();
  engine = await loadEngine({
    mjsUrl: new URL("vendor/micropython.mjs", base).href,
    wasmUrl: new URL("vendor/micropython.wasm", base).href,
    files,
    readText: async (p) => (await fetch(new URL("py/" + p, base))).text(),
  });
  const ms = Math.round(performance.now() - start);
  $("status").textContent = `Astronomy core ready in ${ms} ms.`;
  update();
}

main().catch((err) => {
  showError(`Could not start the astronomy core: ${err.message || err}`);
  $("status").textContent = "";
});
