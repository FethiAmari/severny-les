// Shrink BMW M3 E30 master (Sketchfab glTF, ~70 MB with textures) into
// hosted e30.glb (<=4 MB) fetched lazily by lalla-setti.html chase camera.
// Model: "[FREE] BMW M3 E30" by Martin Trafas, CC-BY-4.0 (see THIRD_PARTY.md).
//   node tools/shrink-e30.mjs <master scene.gltf> [out e30.glb]
// Method: resize textures (baseColor <=1024, normal/metalRough <=512,
// JPEG unless alpha), meshopt simplify (body 0.35, wheels 0.5), quantize.
// Node names (wheel groups per corner) and bounds preserved.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import * as EXT from "@gltf-transform/extensions";
import { weld, simplifyPrimitive, quantize, prune } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = process.argv[2];
const dst = process.argv[3] || path.join(here, "..", "..", "e30.glb");
if (!src) { console.error("usage: node tools/shrink-e30.mjs <scene.gltf> [e30.glb]"); process.exit(1); }

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(EXT.ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();

// ---- textures
for (const tex of root.listTextures()) {
  const img = tex.getImage();
  if (!img) continue;
  const name = tex.getName() || tex.getURI() || "";
  const detail = /normal|metallicRoughness/i.test(name);
  const max = detail ? 512 : 1024;
  const meta = await sharp(img).metadata();
  let pipe = sharp(img).resize({ width: max, height: max, fit: "inside", withoutEnlargement: true });
  const keepAlpha = meta.hasAlpha && !detail;
  const out = keepAlpha
    ? await pipe.png({ compressionLevel: 9 }).toBuffer()
    : await pipe.jpeg({ quality: detail ? 78 : 84 }).toBuffer();
  tex.setImage(new Uint8Array(out));
  tex.setMimeType(keepAlpha ? "image/png" : "image/jpeg");
  console.log("tex", name, meta.width + "x" + meta.height, img.length, "->", out.length);
}

await doc.transform(prune(), weld());

// ---- geometry: ratio by node name; body Object_4..13, wheels the rest
const nodeName = new Map();
for (const n of root.listNodes()) if (n.getMesh()) nodeName.set(n.getMesh(), n.getName());
let before = 0, after = 0, trisB = 0, trisA = 0;
for (const mesh of root.listMeshes()) {
  const name = nodeName.get(mesh) || mesh.getName();
  const body = /^Object_(4|5|6|7|8|9|10|11|12|13)$/.test(name);
  const ratio = body ? 0.35 : 0.5, error = body ? 0.01 : 0.005;
  for (const prim of mesh.listPrimitives()) {
    const n0 = prim.getAttribute("POSITION").getCount();
    before += n0; trisB += (prim.getIndices()?.getCount() || n0) / 3;
    prim.setAttribute("TEXCOORD_1", null);
    prim.setAttribute("TANGENT", null);
    const out = simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error });
    mesh.removePrimitive(prim);
    mesh.addPrimitive(out);
    const n1 = out.getAttribute("POSITION").getCount();
    after += n1; trisA += (out.getIndices()?.getCount() || n1) / 3;
  }
}
console.log("verts", before, "->", after, "tris", Math.round(trisB), "->", Math.round(trisA));

await doc.transform(
  quantize({ pattern: /^(POSITION|NORMAL)$/, quantizePosition: 14, quantizeNormal: 10, quantizationVolume: "scene" }),
  prune()
);
await io.write(dst, doc);
console.log("wrote", dst, fs.statSync(dst).size, "bytes");
