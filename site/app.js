import { loadEngine } from "./engine.js";
import { drawDial, formatHour, hourOfAngle } from "./draw.js";
import { DEFAULTS, RENDERERS } from "./moon.js";
import { checkZone, localFields, zonedToCore } from "./tz.js";

const GREENWICH = { lat: "51.48", lon: "0.00", zone: "Europe/London" };
const STORAGE_KEY = "moonclock.location";
const $ = (id) => document.getElementById(id);

let engine = null;
let moonMap = null;      // grey surface map, once loaded
let lastState = null;    // latest clock state, so settings can redraw the moon
let lastLat = 0;
let frame = 0;

const renderer = RENDERERS[0];
const SETTINGS = [
  // input id, parameter, output id, decimals
  ["edge", "edge", "edge-out", 3],
  ["reach", "glowReach", "reach-out", 2],
  ["strength", "glowStrength", "strength-out", 2],
  ["newglow", "newMoonGlow", "newglow-out", 2],
  ["contrast", "contrast", "contrast-out", 2],
];

function moonParams() {
  const p = { ...DEFAULTS, mirror: lastLat < 0 };
  for (const [id, key] of SETTINGS) p[key] = Number($(id).value);
  p.psi = $("phase-own").checked ? Number($("phase").value) : lastState.phase_angle;
  return p;
}

function drawMoonNow() {
  frame = 0;
  if (!lastState) return;
  const canvas = $("moon");
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(canvas.width, canvas.height);
  const t0 = performance.now();
  renderer.render(image.data, canvas.width, moonParams(), moonMap);
  ctx.putImageData(image, 0, 0);
  $("moon").dataset.renderMs = (performance.now() - t0).toFixed(1);
  for (const [id, , out, d] of SETTINGS) $(out).textContent = Number($(id).value).toFixed(d);
  $("phase-out").textContent = `${Number($("phase").value).toFixed(0)}°`;
}

function drawMoon() {
  if (!frame) frame = requestAnimationFrame(drawMoonNow); // coalesce slider drags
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

function update() {
  if (!engine) return;
  try {
    const i = readInputs();
    const t = zonedToCore(i.y, i.m, i.d, i.hh, i.mm, i.zone);
    const st = engine.state(t.day, t.sec, i.lat, i.lon, t.offset);
    showError("");
    saveLocation({ lat: $("lat").value, lon: $("lon").value, zone: i.zone });
    drawDial($("dial"), st);
    lastState = st;
    lastLat = i.lat;
    drawMoon();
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
  } catch (err) {
    showError(err.message || String(err));
  }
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
  for (const id of ["date", "time", "lat", "lon", "zone"]) $(id).addEventListener("input", update);
  $("now").addEventListener("click", () => { setNow(); update(); });
  $("reset").addEventListener("click", () => { setLocation(GREENWICH); setNow(); update(); });

  $("mechanism").textContent = `${renderer.name}. ${renderer.mechanism} It idealises: ${renderer.idealises}`;
  for (const [id] of SETTINGS) $(id).addEventListener("input", drawMoon);
  $("phase").addEventListener("input", () => { $("phase-own").checked = true; drawMoon(); });
  $("phase-own").addEventListener("input", drawMoon);
  $("settings-reset").addEventListener("click", () => {
    for (const [id, key] of SETTINGS) $(id).value = DEFAULTS[key];
    $("phase-own").checked = false;
    drawMoon();
  });
  loadMoonMap().then((m) => { moonMap = m; drawMoon(); }).catch((err) => {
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
