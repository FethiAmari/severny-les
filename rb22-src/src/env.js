// Night environment map (PMREM) + renderer factory shared by the game and dev viewer.
import * as THREE from 'three';

export function createEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const scene = new THREE.Scene();
  // gradient dome
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(60, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {},
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 zen = vec3(0.012, 0.024, 0.055), hor = vec3(0.07, 0.12, 0.24), low = vec3(0.02, 0.032, 0.06);
          vec3 c = mix(low, hor, smoothstep(0.15, 0.5, h));
          c = mix(c, zen, smoothstep(0.5, 0.95, h));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
  scene.add(dome);
  // bright floodlight panels overhead (give the paint long crisp highlights)
  const panelMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 11, 16) });
  const panelMatCool = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 8, 14) });
  const panels = [
    [0, 34, -6, 22, 0.6, 9], [-22, 24, 8, 8, 0.6, 16], [24, 26, -4, 10, 0.6, 14],
    [4, 20, 26, 16, 0.6, 7], [-14, 16, -26, 10, 0.6, 8], [14, 18, -28, 8, 0.6, 9],
  ];
  for (const [x, y, z, w, h, d] of panels) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), panelMat);
    m.position.set(x, y, z); m.lookAt(0, 0, 0);
    scene.add(m);
  }
  // cool side strips
  for (const sx of [-1, 1]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3, 38), panelMatCool);
    s.position.set(sx * 30, 8, 0);
    scene.add(s);
  }
  // dim floor glow
  const floor = new THREE.Mesh(new THREE.CircleGeometry(55, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.035, 0.045, 0.075) }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.5;
  scene.add(floor);

  const env = pmrem.fromScene(scene, 0.035).texture;
  scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  pmrem.dispose();
  return env;
}

export function createRenderer(canvas, { shadow = true, pixelRatio = 1 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = shadow;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}
