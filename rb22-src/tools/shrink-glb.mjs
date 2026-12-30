// Shrink the master RB22 model (assets/rb22.glb, ~18.8 MB, 219,938 verts)
// into the light hosted model (../rb22.glb, ~5.6 MB, ~67k verts) that
// rb22.html / monza.html fetch at runtime instead of inlining as base64.
//
//   npm run shrink:glb            # assets/rb22.glb -> ../rb22.glb
//   node tools/shrink-glb.mjs in.glb out.glb
//
// Method: prune flat/solid textures, weld, per-mesh meshopt simplify
// (body hardest; tyres/hub/steering protected so the tyre-split and
// steering-pivot code in src-reskin/rb22-reskin.js keeps working), drop
// TANGENT/TEXCOORD_1/TEXCOORD_2, quantize POSITION 14-bit / NORMAL 10-bit.
// Node names Object_4..29, materials, UVs and bounds are preserved
// (max bounds deviation ~5 mm, verified against the master).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import * as EXT from "@gltf-transform/extensions";
import { weld, simplifyPrimitive, quantize, prune } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = process.argv[2] || path.join(here, "..", "assets", "rb22.glb");
const dst = process.argv[3] || path.join(here, "..", "..", "rb22.glb");

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(EXT.ALL_EXTENSIONS);
const doc = await io.read(src);
await doc.transform(prune(), weld());

// node name -> [ratio, error]; unlisted meshes untouched (small parts).
// Ratios key off NODE names (Object_4..29), which is what the reskin uses.
const R = {
  Object_4: [.18, .03], Object_5: [.18, .03], Object_6: [.6, .002], Object_7: [.15, .03],
  Object_8: [.06, .03], Object_9: [.15, .03], Object_21: [.15, .03], Object_22: [.15, .03], Object_23: [.12, .03],
  Object_12: [.22, .008], Object_13: [.7, .008], Object_14: [.5, .008],
  Object_16: [.35, .01], Object_18: [.3, .01],
};
const nodeName = new Map();
for (const n of doc.getRoot().listNodes()) if (n.getMesh()) nodeName.set(n.getMesh(), n.getName());

let before = 0, after = 0;
for (const mesh of doc.getRoot().listMeshes()) {
  const name = nodeName.get(mesh) || mesh.getName();
  for (const prim of mesh.listPrimitives()) {
    const n0 = prim.getAttribute("POSITION").getCount();
    before += n0;
    prim.setAttribute("TEXCOORD_1", null);
    prim.setAttribute("TEXCOORD_2", null);
    prim.setAttribute("TANGENT", null);
    const cfg = R[name];
    if (cfg) {
      const out = simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: cfg[0], error: cfg[1] });
      mesh.removePrimitive(prim);
      mesh.addPrimitive(out);
      const n1 = out.getAttribute("POSITION").getCount();
      after += n1;
      console.log(name, n0, "->", n1);
    } else after += n0;
  }
}
console.log("verts", before, "->", after);

await doc.transform(
  quantize({ pattern: /^(POSITION|NORMAL)$/, quantizePosition: 14, quantizeNormal: 10, quantizationVolume: "scene" }),
  prune()
);
await io.write(dst, doc);
console.log("wrote", dst, fs.statSync(dst).size, "bytes (master", fs.statSync(src).size, "bytes)");
