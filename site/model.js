// The 3D model page (ADR 0004): shapes built by cad/model.py, posed here.
// It shows form, fit and movement. It says nothing about how the light looks.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { loadEngine } from "./engine.js";
import { EXPLODE, shadeAngle } from "./model-pose.js";
import { fromMs } from "./tz.js";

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

const parts = {};
const home = {};       // each part's position before any pulling apart
let centre = new THREE.Vector3();
let distance = 2;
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
  const psi = Number($("phase").value);
  $("phase-out").textContent = `${psi.toFixed(0)}°, ${phaseName(psi).toLowerCase()}`;
  const apart = Number($("explode").value);
  for (const [name, part] of Object.entries(parts)) {
    part.position.copy(home[name]).addScaledVector(new THREE.Vector3(...EXPLODE[name]), apart);
  }
  if (parts.shade) parts.shade.rotation.z = shadeAngle(psi, $("south").checked);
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

async function loadModel() {
  const gltf = await new GLTFLoader().loadAsync(new URL("model.glb", import.meta.url).href);
  scene.add(gltf.scene);
  for (const name of Object.keys(EXPLODE)) {
    const part = gltf.scene.getObjectByName(name);
    if (!part) throw new Error(`the model has no part called ${name}`);
    parts[name] = part;
    home[name] = part.position.clone();
  }
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3());
  centre = box.getCenter(new THREE.Vector3());
  distance = (size.y / 2 / Math.tan((camera.fov * Math.PI) / 360)) * 1.35;
  const mm = (v) => Math.round(v * 1000);
  $("size").textContent = `Overall: ${mm(size.x)} mm wide, ${mm(size.y)} mm tall, ${mm(size.z)} mm deep.`;
}

async function todaysPhase() {
  const base = import.meta.url;
  const files = await (await fetch(new URL("py/files.json", base))).json();
  const engine = await loadEngine({
    mjsUrl: new URL("vendor/micropython.mjs", base).href,
    wasmUrl: new URL("vendor/micropython.wasm", base).href,
    files,
    readText: async (p) => (await fetch(new URL("py/" + p, base))).text(),
  });
  const t = fromMs(Date.now(), 0);
  // The phase does not depend on where you are; Greenwich stands in.
  return engine.state(t.day, t.sec, 51.48, 0.0, 0).phase_angle;
}

function showError(message) {
  $("error").textContent = message;
  $("error").hidden = false;
  console.error(message);
}

async function main() {
  controls.addEventListener("change", draw);
  window.addEventListener("resize", resize);
  let touched = false;
  $("phase").addEventListener("input", () => { touched = true; pose(); });
  for (const id of ["cut", "through", "south"]) $(id).addEventListener("input", pose);
  $("explode").addEventListener("input", () => {
    pose();
    frame(camera.position.clone().sub(controls.target)); // same viewing direction
  });
  $("front").addEventListener("click", () => look(0, 0, 1));
  $("angle").addEventListener("click", () => look(0.8, 0.25, 0.7));
  $("side").addEventListener("click", () => look(1, 0, 0));

  await loadModel();
  resize();
  look(0.8, 0.25, 0.7);
  pose();
  $("status").textContent = "";

  const psi = await todaysPhase();
  if (!touched) {
    $("phase").value = Math.round(psi) % 360;
    pose();
  }
}

main().catch((err) => showError(`Could not show the model: ${err.message || err}`));
