// The 3D model page: shapes built by cad/model.py (ADR 0004), moved by the
// clock's program (firmware/, ADR 0005) through simulated motors. It shows
// form, fit and movement. It says nothing about how the light looks.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { loadEngine } from "./engine.js";
import { EXPLODE, MOTOR_PARTS, moonLight, partRotation } from "./model-pose.js";
import { UNITS, advance, prefersReducedMotion } from "./playback.js";
import { checkZone, fromMs, localFields, offsetAt, zonedToCore } from "./tz.js";
import { zoneSetting } from "./zones.js";

const $ = (id) => document.getElementById(id);
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x24242c);
scene.add(new THREE.HemisphereLight(0xffffff, 0x555566, 3.2));
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.position.set(0.6, 0.8, 1);
scene.add(sun);
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 20);
const controls = new OrbitControls(camera, canvas);

const parts = {};      // what is turned and pulled apart: a part, or its pivot
const home = {};       // each part's position before any pulling apart
let centre = new THREE.Vector3();
let distance = 2;
let rest = {};         // dial angle each turning part is drawn at
let engine = null;
let place = { lat: 51.48, lon: 0.0, zone: "Europe/London" };
let currentMs = Date.now();
let live = true;       // following the real clock
let playing = false;
let lastTick = 0;
let pending = 0;       // the scheduled next tick
let motors = {};       // latest report from the program (empty while the power is off)
let angles = {};       // where the parts really are, whether or not the program runs
let powered = false;
let lastDuty = -1;     // to see whether the light is still fading
// Removes the viewer's half of the globe.
const cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

function draw() {
  renderer.render(scene, camera);
}

function resize() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  draw();
}

function materialsOf(part, change) {
  part.traverse((o) => {
    if (o.isMesh) change(o.material);
  });
}

function phaseName(angle) {
  const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous",
    "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
  return names[Math.round(angle / 45) % 8];
}

function pose() {
  const apart = Number($("explode").value);
  for (const [name, part] of Object.entries(parts)) {
    part.position.copy(home[name]).addScaledVector(new THREE.Vector3(...EXPLODE[name]), apart);
  }
  for (const [motor, name] of Object.entries(MOTOR_PARTS)) {
    if (!parts[name] || angles[motor] === undefined) continue;
    const turn = partRotation(name, angles[motor], rest[name] || 0);
    parts[name].rotation[turn.axis] = turn.radians;
  }
  if (parts.globe) {
    const through = $("through").checked;
    materialsOf(parts.globe, (m) => {
      m.transparent = through;
      m.opacity = through ? 0.25 : 1;
      m.depthWrite = !through;
      m.side = THREE.DoubleSide;
      // The cut follows the globe when the parts are pulled apart.
      m.clippingPlanes = $("cut").checked ? [cut] : [];
      m.needsUpdate = true;
    });
    cut.constant = apart * -EXPLODE.globe[1];
  }
  draw();
}

const pad = (n, w = 2) => String(n).padStart(w, "0");

function showTime() {
  const f = localFields(currentMs, place.zone);
  if (document.activeElement !== $("date")) $("date").value = `${pad(f.year, 4)}-${pad(f.month)}-${pad(f.day)}`;
  if (document.activeElement !== $("time")) $("time").value = `${pad(f.hour)}:${pad(f.minute)}`;
}

function utcLabel(seconds) {
  const sign = seconds < 0 ? "-" : "+";
  const abs = Math.abs(seconds);
  const minutes = Math.round((abs % 3600) / 60);
  return `UTC${sign}${Math.floor(abs / 3600)}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`;
}

/** Room light slider, 0 to 1, as lux on a log scale: 0 is dark, 1 is about 1000 lux. */
function roomLux() {
  return 10 ** (3 * Number($("room").value)) - 1;
}

function showLight(report) {
  const lux = roomLux();
  $("room-out").textContent = lux < 1 ? "dark" : `${Math.round(lux)} lux`;
  const duty = report.duty;
  const lit = (1 - Math.cos((report.phase_angle ?? 0) * (Math.PI / 180))) / 2;
  $("moon-out").textContent = report.powered
    ? `Sensor reads ${report.light.reading} of 1023. LED at ${Math.round(duty * 100)}%.`
    : "LED off.";
  // The glow of the globe and LED in the picture.
  const glow = report.powered ? moonLight(duty, lit) : 0;
  for (const name of ["globe", "led"]) {
    if (!parts[name]) continue;
    materialsOf(parts[name], (m) => {
      if (!m.emissive) return;
      m.emissive.set(0xffc060);
      m.emissiveIntensity = name === "led" ? 0.2 + 1.6 * glow : 1.6 * glow;
    });
  }
}

function showZone(report, setting) {
  if (!report.powered) return;
  const rules = { eu: "European summer-time rule", us: "US summer-time rule", none: "no summer time" };
  $("zone-note").textContent = setting
    ? `Local time is ${utcLabel(report.offset)}, worked out by the program from its zone setting for ${place.zone} (standard ${utcLabel(setting[0])}, ${rules[setting[1]]}).`
    : `Local time is ${utcLabel(report.offset)}. The program has no rule for ${place.zone}, so it is given the browser's offset here.`;
}

function showMotors(report) {
  const body = $("motors").tBodies[0];
  const deg = (v) => (v === null || v === undefined ? "unknown" : `${v.toFixed(1)}°`);
  // In a fixed order: MicroPython's dictionaries do not keep one.
  const rows = Object.keys(MOTOR_PARTS).map((name) => {
    const m = report.motors ? report.motors[name] : null;
    const cells = m
      ? [name, deg(m.target), deg(m.believed), deg(report.angles[name]), m.slips ? `${m.state} (${m.slips} corrected)` : m.state]
      : [name, "-", "off", deg(report.angles[name]), "power off"];
    const tr = document.createElement("tr");
    for (const text of cells) {
      const td = document.createElement("td");
      td.textContent = text;
      tr.append(td);
    }
    return tr;
  });
  body.replaceChildren(...rows);
  const sun = { polar_day: " The sun does not set: marks parked.", polar_night: " The sun does not rise: marks parked." };
  if (!report.powered) {
    $("reading").textContent = "Power is off. The program has forgotten where the parts are.";
  } else if (report.phase === "homing") {
    $("reading").textContent = "Finding home: each part turns until it finds its sensor.";
  } else {
    const faulty = Object.keys(MOTOR_PARTS).filter((n) => report.motors[n].state === "fault");
    const fault = faulty.length ? ` Fault: no sensor found for ${faulty.join(", ")}.` : "";
    $("reading").textContent = `${phaseName(report.phase_angle)}.${sun[report.kind] || ""}${fault}`;
  }
}

/** One turn of the program: move time on, run the motors, show them. */
function tick() {
  clearTimeout(pending);
  cancelAnimationFrame(pending);
  if (!engine) return;
  const now = performance.now();
  // At most a second at once, so a stalled tab does not teleport the motors.
  const elapsed = lastTick ? Math.min(1000, now - lastTick) : 0;
  lastTick = now;
  if (playing) {
    const unit = UNITS.find((u) => u.id === $("speed").value) || UNITS[0];
    const next = advance(currentMs, elapsed / 1000, unit);
    currentMs = next.ms;
    if (next.atLimit) setPlaying(false);
  } else if (live) {
    currentMs = Date.now();
  }
  const t = fromMs(currentMs, offsetAt(currentMs, place.zone));
  // With reduced motion the motors are given all the time they need at once.
  const budget = prefersReducedMotion(window) ? 60000 : Math.round(elapsed);
  // The program works out the local offset itself where it has a rule for the zone;
  // otherwise it is handed the browser's offset, and the page says so.
  const setting = zoneSetting(place.zone);
  if (setting) engine.setZone(setting[0], setting[1]);
  else engine.setZone(t.offset, "none");
  const report = engine.tick(t.day, t.sec, budget);
  showZone(report, setting);
  showLight(report);
  motors = report.motors || {};
  angles = report.angles;
  powered = report.powered;
  showTime();
  showMotors(report);
  pose();
  const fading = Math.abs(report.duty - lastDuty) > 1e-6;
  lastDuty = report.duty;
  const busy = fading || playing || Object.values(motors).some((m) => m.state === "homing" || m.state === "moving");
  pending = busy ? requestAnimationFrame(tick) : setTimeout(tick, 1000);
}

function showPowerControls(on) {
  $("power").textContent = on ? "Cut power" : "Restore power";
  $("knock").disabled = on;
}

function setPlaying(on) {
  playing = on;
  if (on) live = false;
  $("play").textContent = on ? "Pause" : "Play";
  $("play").setAttribute("aria-pressed", String(on));
}

function typedTime() {
  const [y, m, d] = $("date").value.split("-").map(Number);
  const [hh, mm] = $("time").value.split(":").map(Number);
  if (!y || y < 1950 || y > 2099 || Number.isNaN(hh)) return; // half typed
  const t = zonedToCore(y, m, d, hh, mm, place.zone);
  setPlaying(false);
  live = false;
  currentMs = (t.day + 10957) * 86400000 + t.sec * 1000;
  tick();
}

/** The place saved by the front view in this browser, if any; nothing is sent anywhere. */
function savedPlace() {
  try {
    const saved = JSON.parse(localStorage.getItem("moonclock.location"));
    const lat = Number(saved.lat);
    const lon = Number(saved.lon);
    checkZone(saved.zone);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon, zone: saved.zone, saved: true };
  } catch {
    /* nothing saved, or storage is blocked */
  }
  return { ...place, saved: false };
}

// Keep the whole model in view: further back, and aimed forward, as it comes apart.
function frame(direction) {
  const apart = Number($("explode").value);
  const narrow = Math.max(1, 0.85 / camera.aspect); // stand further back on a tall, narrow screen
  controls.target.copy(centre).add(new THREE.Vector3(0, 0, 0.2 * apart));
  camera.position.copy(direction).normalize().multiplyScalar(distance * (1 + 0.4 * apart) * narrow).add(controls.target);
  controls.update();
  draw();
}

function look(x, y, z) {
  frame(new THREE.Vector3(x, y, z));
}

let loaded = null;      // the scene of the design on show

/** Load one design (an entry of variants.json) in place of the one on show. */
async function loadModel(variant) {
  const gltf = await new GLTFLoader().loadAsync(new URL(variant.file, import.meta.url).href);
  if (loaded) scene.remove(loaded);
  loaded = gltf.scene;
  scene.add(gltf.scene);
  for (const name of Object.keys(EXPLODE)) {
    const part = gltf.scene.getObjectByName(name);
    if (!part) throw new Error(`the model has no part called ${name}`);
    parts[name] = part;
    home[name] = part.position.clone();
  }
  // The hand and marks turn about the dial's centre, so each gets a pivot there.
  gltf.scene.updateMatrixWorld(true);
  for (const name of Object.keys(variant.rest)) {
    const part = parts[name];
    const pivot = new THREE.Group();
    pivot.position.set(...variant.dial);
    part.parent.add(pivot);
    pivot.updateMatrixWorld(true);
    pivot.attach(part);
    parts[name] = pivot;
    home[name] = pivot.position.clone();
  }
  rest = variant.rest;
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3());
  centre = box.getCenter(new THREE.Vector3());
  distance = (size.y / 2 / Math.tan((camera.fov * Math.PI) / 360)) * 1.35;
  const [w, h, d] = variant.size_mm;
  $("size").textContent = `${variant.label}: about ${w} mm wide, ${h} mm tall, ${d} mm deep.`;
}

async function loadProgram() {
  const base = import.meta.url;
  const files = await (await fetch(new URL("py/files.json", base))).json();
  return loadEngine({
    mjsUrl: new URL("vendor/micropython.mjs", base).href,
    wasmUrl: new URL("vendor/micropython.wasm", base).href,
    files,
    readText: async (p) => (await fetch(new URL("py/" + p, base))).text(),
  });
}

function showError(message) {
  $("error").textContent = message;
  $("error").hidden = false;
  console.error(message);
}

async function main() {
  controls.addEventListener("change", draw);
  window.addEventListener("resize", resize);
  for (const id of ["cut", "through"]) $(id).addEventListener("input", pose);
  $("explode").addEventListener("input", () => {
    pose();
    frame(camera.position.clone().sub(controls.target)); // same viewing direction
  });
  $("front").addEventListener("click", () => look(0, 0, 1));
  $("angle").addEventListener("click", () => look(0.8, 0.25, 0.7));
  $("side").addEventListener("click", () => look(1, 0, 0));

  const variants = await (await fetch(new URL("variants.json", import.meta.url))).json();
  for (const v of variants) {
    const option = document.createElement("option");
    option.value = v.id;
    option.textContent = v.label;
    $("design").append(option);
  }
  await loadModel(variants[0]);
  $("design").addEventListener("change", async () => {
    const v = variants.find((x) => x.id === $("design").value) || variants[0];
    const direction = camera.position.clone().sub(controls.target);
    $("design").disabled = true;
    try {
      await loadModel(v);
      frame(direction); // the same viewing direction, framed for the new size
      lastDuty = -1; // redraw the glow on the new parts
      pose();
      tick();
    } catch (err) {
      showError(`Could not load that design: ${err.message || err}`);
    } finally {
      $("design").disabled = false;
    }
  });
  resize();
  look(0.8, 0.25, 0.7);
  pose();
  $("status").textContent = "";

  place = savedPlace();
  $("where").textContent = place.saved
    ? "Using the location saved by the front view in this browser."
    : "Greenwich. A location set on the front view is used here too.";
  for (const u of UNITS) {
    const option = document.createElement("option");
    option.value = u.id;
    option.textContent = u.label;
    $("speed").append(option);
  }
  const reduced = prefersReducedMotion(window);
  $("play").disabled = reduced;
  $("motion-note").hidden = !reduced;
  engine = await loadProgram();
  engine.configure(place.lat, place.lon);
  $("play").addEventListener("click", () => { setPlaying(!playing); lastTick = 0; tick(); });
  $("now").addEventListener("click", () => { setPlaying(false); live = true; tick(); });
  $("power").addEventListener("click", () => {
    engine.power(!powered);
    lastTick = 0;
    showPowerControls(!powered);
    tick();
  });
  $("knock").addEventListener("click", () => {
    for (const [name, count] of [["shade", 900], ["hand", -1100], ["sunrise", 400], ["sunset", -700]]) engine.fault("knock", name, count);
    lastTick = 0;
    tick();
  });
  $("room").addEventListener("input", () => { engine.room(roomLux()); lastTick = 0; tick(); });
  engine.room(roomLux());
  $("lose").addEventListener("click", () => { engine.fault("lose", "hand", 50); lastTick = 0; tick(); });
  engine.power(true);
  showPowerControls(true);
  for (const id of ["date", "time"]) $(id).addEventListener("change", typedTime);
  tick();
}

main().catch((err) => showError(`Could not show the model: ${err.message || err}`));
