import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import leftUrl from './assets/left.glb?url';
import rightUrl from './assets/right.glb?url';
import { Hand, POSE } from './hand.js';

const WALL = '#2546cf';
const LAST = 1023;
const MIN_RATE = 0.25, MAX_RATE = 10; // counts per second
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Stage ----------
const canvas = document.getElementById('stage');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  document.getElementById('unsupported').hidden = false;
  document.querySelector('.speed').hidden = true;
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(WALL);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;

const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);

const key = new THREE.DirectionalLight('#fff3e0', 2.7);
key.position.set(-4.6, 5, 5.4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -5.5, right: 5.5, top: 4.5, bottom: -5.5, near: 1, far: 16 });
key.shadow.radius = 2.5;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.015;
const rim = new THREE.DirectionalLight('#9db4ff', 1.6);
rim.position.set(5, 2, -1);
// A soft pool of light on the wall behind the hands.
const pool = new THREE.SpotLight('#dfe6ff', 62, 0, 0.62, 1);
pool.position.set(0, 4.5, 6);
pool.target.position.set(0, 0.5, -1.5);
scene.add(key, key.target, rim, pool, pool.target);

const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.95, dithering: true }));
wall.position.z = -1.5;
wall.receiveShadow = true;
scene.add(wall);

function makeSleeve() {
  const pts = [[0.2, 0.02], [0.33, 0.03], [0.4, 0.0], [0.43, -0.07], [0.435, -0.45], [0.42, -0.53], [0.385, -0.56],
    [0.4, -0.62], [0.44, -0.9], [0.5, -1.6], [0.56, -3], [0.66, -6], [0.85, -12]].map(([x, y]) => new THREE.Vector2(x, y));
  const curve = new THREE.SplineCurve(pts);
  const geo = new THREE.LatheGeometry(curve.getPoints(130), 176);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i));
    const folds = THREE.MathUtils.smoothstep(-y, 0.6, 1.1) * (0.012 * Math.sin(y * 5.3 + Math.sin(a + y * 0.7) * 2.2) + 0.009 * Math.sin(y * 8.7 + a * 2));
    const cuff = THREE.MathUtils.smoothstep(-y, 0.0, 0.08) * (1 - THREE.MathUtils.smoothstep(-y, 0.47, 0.55));
    const ribs = cuff * 0.011 * Math.sqrt(Math.abs(Math.cos(a * 22)));
    const k = 1 + (folds + ribs) / 0.45;
    p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * k * 0.82);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: '#1d3abf', roughness: 0.8, side: THREE.DoubleSide,
  }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ---------- Counting ----------
// Read left to right the fingers are the digits of a ten-bit number:
// left thumb 512, left pinky 32, right pinky 16, right thumb 1.
let count = 0, elapsed = 0, rate = 1, paused = false;
const springs = Array.from({ length: 10 }, () => ({ x: 0, v: 0 }));

function targetFor(bit) { return (count >> bit) & 1; }

function stepSprings(dt) {
  // Faster counting needs quicker fingers, so each one arrives before the next count.
  const w = Math.max(15, rate * 7), z = 0.86;
  const n = Math.max(1, Math.ceil(dt * w * 6)), h = dt / n;
  springs.forEach((s, bit) => {
    const goal = targetFor(bit);
    for (let i = 0; i < n; i++) {
      s.v += (w * w * (goal - s.x) - 2 * z * w * s.v) * h;
      s.x += s.v * h;
    }
  });
}

// ---------- Hands ----------
const raised = { value: new THREE.Color('#ff8800') };
const loader = new GLTFLoader();
const [leftFile, rightFile] = await Promise.all([loader.loadAsync(leftUrl), loader.loadAsync(rightUrl)]);
const hands = [
  new Hand(leftFile, -1, { lift: { value: [0, 0, 0, 0, 0] }, raised }),
  new Hand(rightFile, 1, { lift: { value: [0, 0, 0, 0, 0] }, raised }),
];
for (const h of hands) {
  h.group.scale.setScalar(10); // metres to scene units
  const sleeve = makeSleeve();
  sleeve.scale.setScalar(0.1);
  h.group.add(sleeve);
  scene.add(h.group, h.mesh);
}

const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = (e.clientY / innerHeight) * 2 - 1;
});

let spread = 1.25, dist = 9;
function resize() {
  const w = innerWidth, h = innerHeight, aspect = w / h;
  renderer.setSize(w, h, false);
  camera.aspect = aspect;
  spread = aspect < 1 ? 0.95 : 1.12;
  // Fit both hands with the thumbs out, whichever way the screen is turned.
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  dist = Math.max(3.5 / 2 / tan, (spread + 1.3) / (tan * aspect));
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

function frame(t, dt) {
  const move = calm.matches ? 0 : 1;
  const follow = 1 - Math.exp(-dt * 4);
  pointer.sx += (pointer.x * move - pointer.sx) * follow;
  pointer.sy += (pointer.y * move - pointer.sy) * follow;

  hands.forEach((h, i) => {
    const s = h.side, p = t * 0.9 + i * 1.3;
    h.group.position.set(s * spread, -0.75 + Math.sin(p) * 0.018 * move, 0);
    h.group.rotation.set(-0.06 + Math.sin(p * 0.8) * 0.012 * move, -s * 0.16, -s * 0.07 + Math.sin(p * 0.6) * 0.008 * move);
    // Bits 0-4 run thumb to pinky on the right; bits 5-9 run pinky to thumb on the left.
    h.pose(s > 0 ? [0, 1, 2, 3, 4].map((b) => springs[b].x) : [9, 8, 7, 6, 5].map((b) => springs[b].x));
  });
  camera.position.set(pointer.sx * 0.7, 0.12 - pointer.sy * 0.35, dist);
  camera.lookAt(0, -0.12, 0);
  renderer.render(scene, camera);
}

// Drop resolution a step at a time if the graphics card can't keep up.
let slow = 0;
function keepSmooth(ms) {
  slow = ms > 22 && ms < 200 ? slow + 1 : Math.max(0, slow - 2);
  const ratio = renderer.getPixelRatio();
  if (slow > 45 && ratio > 1) { renderer.setPixelRatio(Math.max(1, ratio * 0.8)); slow = 0; }
}

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(Math.max(now - last, 0) / 1000, 0.1);
  keepSmooth(now - last);
  last = now;
  if (!paused) {
    elapsed += dt * rate;
    while (elapsed >= 1) { elapsed -= 1; count = count === LAST ? 0 : count + 1; }
  }
  stepSprings(dt);
  frame(now / 1000, dt);
  canvas.classList.add('ready');
});

// ---------- Speed ----------
const slider = document.getElementById('speed'), pace = document.getElementById('pace');
// Rounded to exactly what the label says.
const toRate = (v) => {
  const r = MIN_RATE * (MAX_RATE / MIN_RATE) ** ((v - 1) / 99);
  return r < 0.95 ? 10 / Math.round(10 / r) : Math.round(r * 10) / 10;
};
const toValue = (r) => Math.round(1 + (99 * Math.log(r / MIN_RATE)) / Math.log(MAX_RATE / MIN_RATE));

function describe(r) {
  if (r < 0.95) return `One count every ${(1 / r).toFixed(1).replace('.0', '')} seconds`;
  const n = r < 9.95 ? r.toFixed(1).replace('.0', '') : '10';
  return n === '1' ? '1 count a second' : `${n} counts a second`;
}
function showPace() {
  const text = paused ? 'Paused' : describe(rate);
  pace.textContent = text;
  slider.setAttribute('aria-valuetext', text);
  const f = slider.value / 100;
  slider.style.setProperty('--fill', `calc(${f * 100}% + ${13 - 26 * f}px)`);
}
function setSpeed(v) { // 0 is paused
  v = Math.min(100, Math.max(0, v));
  slider.value = v;
  paused = v === 0;
  if (!paused) {
    rate = toRate(v);
    try { localStorage.setItem('speed', v); } catch { /* private browsing */ }
  }
  showPace();
}
function togglePause() {
  if (paused && +slider.value === 0) return setSpeed(toValue(rate));
  paused = !paused;
  showPace();
}
// Jump by the counts that fit in that many seconds at the current speed,
// stopping at either end of the run.
function skip(seconds) {
  const at = Math.min(LAST, Math.max(0, count + elapsed + seconds * rate));
  count = Math.floor(at);
  elapsed = at - count;
}
for (const [id, seconds] of [['back', -10], ['forward', 10]]) {
  document.getElementById(id).addEventListener('click', (e) => {
    skip(seconds);
    if (e.detail) e.currentTarget.blur(); // after a mouse click, leave Space for pausing
  });
}
slider.addEventListener('input', () => setSpeed(+slider.value));
slider.addEventListener('pointerup', () => slider.blur());
canvas.addEventListener('click', togglePause);
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) togglePause(); }
  else if (e.target !== slider && e.key === 'ArrowRight') skip(10);
  else if (e.target !== slider && e.key === 'ArrowLeft') skip(-10);
  else if (e.target !== slider && e.key === 'ArrowUp') setSpeed(+slider.value + 4);
  else if (e.target !== slider && e.key === 'ArrowDown') setSpeed(+slider.value - 4);
});
let saved = 0;
try { saved = +localStorage.getItem('speed') || 0; } catch { /* private browsing */ }
setSpeed(saved >= 1 && saved <= 100 ? saved : toValue(1));

if (import.meta.env.DEV) {
  window.__dev = { THREE, POSE, hands, springs, scene, key, camera, renderer,
    get count() { return count; },
    show(n) { count = n; elapsed = 0; paused = true; showPace(); springs.forEach((s, b) => { s.x = targetFor(b); s.v = 0; }); } };
}
