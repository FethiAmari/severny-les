// Shared RB22 reskin transform (minus-34.html -> html string).
// Used by tools/build-reskin.mjs (rb22.html) and tools/build-monza.mjs (monza.html).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, "..");          // rb22-src
export const repo = path.resolve(root, "..");          // severny-les

export function applyReskin(htmlInput, { log = true } = {}) {
  let html = htmlInput.replace(/\r\n/g, "\n");
  const reskin = fs.readFileSync(path.join(root, "src-reskin", "rb22-reskin.js"), "utf8");
  const bundle = fs.readFileSync(path.join(root, "assets", "gltf-loader.bundle.js"), "utf8");
  // Light build: the RB22 model is NOT inlined (that was ~25 MB of base64
  // per page). The page fetches the shrunk ../rb22.glb at runtime
  // (tools/shrink-glb.mjs), so it downloads once and caches across pages.
  if (!fs.existsSync(path.join(repo, "rb22.glb")))
    throw new Error("repo-root rb22.glb missing: run `npm run shrink:glb` first");

  for (const [name, text] of [["reskin", reskin], ["bundle", bundle]]) {
    if (/<\/script/i.test(text)) throw new Error(name + " contains </script");
  }

  // ---------------------------------------------------------------- html header scripts
  const mainTag = "<script>(() => {";
  const firstMain = html.indexOf(mainTag);
  if (firstMain < 0) throw new Error("main script tag not found");
  const injected =
    `<script id="rb22-gltf-bundle">window.__rb22MakeGLTF=function(){${bundle}\nreturn RB22GLTF;};</script>\n` +
    `<script id="rb22-reskin-src">${reskin}</script>\n`;
  html = html.slice(0, firstMain) + injected + html.slice(firstMain);

  // ---------------------------------------------------------------- winter-scoped patches
  const winterIdx = html.indexOf("function mountWinter(launch) {");
  if (winterIdx < 0) throw new Error("mountWinter not found");
  const head = html.slice(0, winterIdx);
  let code = html.slice(winterIdx);

  function patch(name, oldText, newText) {
    const at = code.indexOf(oldText);
    if (at < 0) throw new Error("patch " + name + ": pattern not found");
    if (code.indexOf(oldText, at + 1) >= 0) throw new Error("patch " + name + ": pattern not unique");
    code = code.slice(0, at) + newText + code.slice(at + oldText.length);
    if (log) console.log("patched", name);
  }

  // 1. buildInterior early return into the RB22 rig
  patch("buildInterior hook",
    `    function buildInterior() {\n      const c = cabin, mat =`,
    `    function buildInterior() {\n` +
    `      if (typeof __rb22BuildInterior === "function") {\n` +
    `        const rb22 = __rb22BuildInterior({ T, V, room, cabin, cam, renderer, detail, handheld, phoneLayout, endless, getDetail: () => detail, lanternColors, roseLampColor, piece, group, PI, mix, smoothEdge, world, updRoad, cacheFog, updForest, lightUniforms, getOriginS: () => renderOriginS });\n` +
    `        if (rb22) return rb22;\n` +
    `      }\n` +
    `      const c = cabin, mat =`);

  // 2. no sedan below-dash occluder, no bonnet shell, no glass film
  patch("belowDash", `      belowDash.visible = !peek;\n`, `      belowDash.visible = false;\n`);
  patch("drawBonnet", `      drawBonnet(peek);\n`, ``);
  patch("flushFilm", `      if (!peek) flushFilm(t);\n`, ``);

  // 3. camera: F1 eye point and framing
  patch("cameraPose normal",
`      cam.position.set(
        driverAxisX + driverCamera.x * 0.01 + st.headX + 2e-3 * motion * sin(distance * 0.243) + 0.205 * lean + hit * st.strikeSide,
        1.083 + driverCamera.y * 0.01 + rough - 0.102 * lean * lean + hit * st.strikeUp,
        0.14 - driverCamera.forward * 0.01 + st.headZ + st.seatBack - 0.016 * abs(st.look) + hit * 0.26 * st.strikePitch
      );
      cam.rotation.set(
        -0.139 + driverCamera.pitch * PI / 180 + lookUp + rough * 0.94 + 0.22 * st.bodyPitch - 0.24 * st.roadPitch + hit * st.strikePitch,
        st.look + userYaw + hit * st.hitHeading,
        -0.24 * st.bodyRoll - 0.32 * st.roadRoll + rough * 0.61 + userRoll - lean + hit * st.strikeRoll,
        "YXZ"
      );`,
`      cam.position.set(
        driverCamera.x * 0.01 + st.headX + 2e-3 * motion * sin(distance * 0.243) + 0.10 * lean + hit * st.strikeSide,
        0.86 + driverCamera.y * 0.01 + rough - 0.055 * lean * lean + hit * st.strikeUp,
        -0.24 - driverCamera.forward * 0.01 + st.headZ + st.seatBack - 0.012 * abs(st.look) + hit * 0.26 * st.strikePitch
      );
      cam.rotation.set(
        -0.14 + driverCamera.pitch * PI / 180 + lookUp + rough * 0.94 + 0.22 * st.bodyPitch - 0.24 * st.roadPitch + hit * st.strikePitch,
        st.look + userYaw + hit * st.hitHeading,
        -0.24 * st.bodyRoll - 0.32 * st.roadRoll + rough * 0.61 + userRoll - 0.4 * lean + hit * st.strikeRoll,
        "YXZ"
      );`);

  patch("cameraPose inspectMirror",
`      } else if (inspectMirror) {
        cam.position.set(driverAxisX + driverCamera.x * 0.01, 1.083 + driverCamera.y * 0.01, 0.14 - driverCamera.forward * 0.01);
        const dx = (inspectMirror < 0 ? -0.632 : 1.283) - cam.position.x;
        const dz = 0.878 + cam.position.z;
        const yaw = Math.atan2(-dx, dz) - (inspectMirror < 0 ? 0.145 : 0.108);
        cam.rotation.set(Math.atan2(1.04 - cam.position.y, Math.hypot(dx, dz)), yaw, 0, "YXZ");
      } else if (window.pioneer.focus) {`,
`      } else if (inspectMirror) {
        cam.position.set(driverCamera.x * 0.01, 0.86 + driverCamera.y * 0.01, -0.24 - driverCamera.forward * 0.01);
        const dx = (inspectMirror < 0 ? -0.67 : 0.67) - cam.position.x;
        const dz = cam.position.z + 0.688;
        const yaw = Math.atan2(-dx, dz) - (inspectMirror < 0 ? 0.05 : 0.05);
        cam.rotation.set(Math.atan2(0.739 - cam.position.y, Math.hypot(dx, dz)), yaw, 0, "YXZ");
      } else if (window.pioneer.focus) {`);

  // 4. impact pose constants (head nods / hits inside the RB22 tub)
  patch("impact pole",
`          cam.position.z = mix(cam.position.z, -0.341, reach2);
          cam.position.y = mix(cam.position.y, 0.978, dip2);`,
`          cam.position.z = mix(cam.position.z, -0.72, reach2);
          cam.position.y = mix(cam.position.y, 0.755, dip2);`);
  patch("impact crash",
`      cam.position.x = mix(cam.position.x, driverAxisX + offset + 0.015 * side * rest, reach);
      cam.position.y = mix(cam.position.y, 1.003 - 0.025 * severity - 0.027 * rest + 0.03 * recoil - 8e-3 * wobble, down);
      cam.position.z = mix(cam.position.z, -0.326 - 0.015 * severity + 0.093 * recoil + (st.recoverableHit ? -5e-3 : 0.013) * rest, reach);
      const narrow = smoothEdge(17.5, 35, activeFocal);
      const nod = -0.416 - 0.044 * severity - 0.047 * rest + 0.168 * recoil - 0.058 * wobble + 0.175 * narrow;`,
`      cam.position.x = mix(cam.position.x, offset + 0.015 * side * rest, reach);
      cam.position.y = mix(cam.position.y, 0.86 - 0.025 * severity - 0.027 * rest + 0.03 * recoil - 8e-3 * wobble, down);
      cam.position.z = mix(cam.position.z, -0.72 - 0.015 * severity + 0.093 * recoil + (st.recoverableHit ? -5e-3 : 0.013) * rest, reach);
      const narrow = smoothEdge(17.5, 35, activeFocal);
      const nod = -0.32 - 0.044 * severity - 0.047 * rest + 0.168 * recoil - 0.058 * wobble + 0.175 * narrow;`);

  // 5. wider F1 lens: 17.5 -> 23.1 keeps the slider semantics but adds ~14 deg
  patch("projection focal", `Math.tan(PI / 6) * (17.5 / focal) * 0.98`, `Math.tan(PI / 6) * (23.1 / focal) * 0.98`);

  // 6. title screen shot in the RB22 cockpit
  patch("titleShot", `st.titleShot = { x: 0.17, y: 1.021, z: -0.627, pitch: 0.257, yaw: -0.52, roll: -0.045, focal: 14 };`,
    `st.titleShot = { x: 0.0, y: 0.86, z: -0.24, pitch: 0.045, yaw: 0.05, roll: -0.035, focal: 18 };`);

  // 7. lazy motion-blur proxies: the GLB arrives asynchronously, so movingParts is
  //    populated after driverShutterPass() has been constructed.
  patch("shutter parts open",
`      const parts = rig.movingParts.map((root) => {`,
`      let parts = [];
      function buildParts() {
        parts = rig.movingParts.map((root) => {`);
  patch("shutter parts close",
`        return { root, before, transform, pairs };
      });
      function begin(st, prior) {`,
`        return { root, before, transform, pairs };
      });
      }
      function begin(st, prior) {
        if (parts.length < rig.movingParts.length) buildParts();`);

  // 8. FX: replace the closed-glass block with open-cockpit road view
  {
    const startMark = " if(interior.a<.999){\n";
    const endMark = " vec3 rgb=outside*(1.-interior.a)+interior.rgb;";
    const a = code.indexOf(startMark);
    if (a < 0) throw new Error("fx start not found");
    const b = code.indexOf(endMark, a);
    if (b < 0) throw new Error("fx end not found");
    const block = `  if(interior.a<.999){
    // Open cockpit: there is no glass, wipers or film. Only motion smear from the
    // previous frame's camera, then the world seen straight past the car.
    float z=texture2D(depth,readUV(uv)).r;
    vec4 src=previous*vec4(uv*2.-1.,z*2.-1.,1.);
    vec2 dv=(src.xy/src.w*.5+.5-uv);
    vel=length(dv);dv*=min(1.,.049/max(.0001,vel));
    float jitter=random2((gl_FragCoord.xy+vec2(0.,directFinish*noiseOrigin))+tick*213.)-.5;
    vec3 smear=vec3(0.);
    for(int i=0;i<13;i++){
      float u=(float(i)-6.+jitter)/12.;
      smear+=sceneRead(tex,clamp(uv+u*dv,vec2(.0002),vec2(.9998))).rgb;
    }
    outside=smear/13.;
  }
`;
    code = code.slice(0, a) + block + code.slice(b);
    if (log) console.log("patched fx open-cockpit block");
  }

  return head + code;
}
