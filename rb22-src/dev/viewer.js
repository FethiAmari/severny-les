// Dev-only car viewer: renders the RB22 model from preset camera angles.
import * as THREE from 'three';
import { createEnvironment, createRenderer } from '../src/env.js';
import { buildCar, CAR_DIMS } from '../src/car-model.js';

const canvas = document.getElementById('c');
const renderer = createRenderer(canvas, { pixelRatio: 1 });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a1220);
scene.environment = createEnvironment(renderer);
scene.environmentIntensity = 0.9;

// lights
const hemi = new THREE.HemisphereLight(0x9db8ff, 0x1a2238, 0.9);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xdde8ff, 2.6);
key.position.set(6, 10, -8); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 6; key.shadow.camera.bottom = -6;
key.shadow.bias = -0.0004;
scene.add(key);
const rim = new THREE.DirectionalLight(0x7fa6ff, 1.6);
rim.position.set(-7, 5, 9); scene.add(rim);

// ground
const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: 0x12203a, roughness: 0.75, metalness: 0.1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const carRig = buildCar();
scene.add(carRig.group);

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 300);
const state = { u: 0, steer: 0, steerAngle: 0, speed: 0, gear: 3, rpm: 11800, aero: 0, aeroOpen: false, throttle: 0.8, brake: 0, manual: false, reversing: false };
let currentView = 'side';
const views = {
  side: { pos: [6.5, 1.1, 0.0], look: [0, 0.45, 0], fov: 32 },
  front34: { pos: [4.2, 1.6, -6.2], look: [0, 0.42, -0.2], fov: 34 },
  rear34: { pos: [-4.0, 1.5, 6.4], look: [0, 0.45, 0.2], fov: 34 },
  front: { pos: [0, 0.9, -7.5], look: [0, 0.4, 0], fov: 28 },
  rear: { pos: [0, 1.0, 8.0], look: [0, 0.45, 0], fov: 28 },
  top: { pos: [0.01, 9.5, -0.5], look: [0, 0.3, -0.3], fov: 34 },
  cockpit: { pos: [CAR_DIMS.eye.x, CAR_DIMS.eye.y, CAR_DIMS.eye.z], look: [0, 0.74, -3], fov: 72, hideDriver: true, cockpit: true },
  cockpitSide: { pos: [0.0, 0.80, 0.06], look: [0, 0.65, -1.4], fov: 80, hideDriver: true, cockpit: true },
  cockpitDown: { pos: [0, 0.82, 0.06], look: [0, 0.55, -0.44], fov: 70, hideDriver: true, cockpit: true },
  chase: { pos: [0, 1.9, 6.2], look: [0, 0.5, -1.4], fov: 48 },
  wheel: { pos: [1.9, 0.5, -2.4], look: [0.8, 0.36, -1.7], fov: 30 },
  drs: { pos: [-4.0, 1.5, 6.4], look: [0, 0.45, 0.2], fov: 34, aero: 1 },
};

function setView(name) {
  const v = views[name] || views.side;
  currentView = name;
  camera.fov = v.fov; camera.updateProjectionMatrix();
  camera.position.set(...v.pos);
  camera.lookAt(...v.look);
  state.aero = v.aero || 0; state.aeroOpen = !!v.aero;
  carRig.update(state, 0.016, { driver: !v.hideDriver, forceDisplay: true });
  if (v.cockpit) { carRig.parts.helmet.visible = false; carRig.parts.wheels && carRig.group.traverse(() => {}); }
  // hide driver group & mirror occlusion for cockpit
  carRig.parts.driver.visible = !v.hideDriver;
  renderer.render(scene, camera);
}
window.__viewer = { setView, rig: carRig, state, renderer, scene, camera, views, CAR_DIMS };

function loop() {
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}
addEventListener('resize', resize);
resize();
setView('side');
renderer.render(scene, camera);
loop();
