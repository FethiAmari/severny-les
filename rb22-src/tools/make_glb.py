"""Pack assets/scene.gltf + scene.bin + textures into a single rb22.glb.

Textures are recompressed with Pillow so the embedded model stays small enough
to ship inside the single-file HTML game. Run:  python tools/make_glb.py
"""
import io
import json
import os
import struct
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.normpath(os.path.join(HERE, "..", "assets"))
GLTF = os.path.join(ASSETS, "scene.gltf")
BIN = os.path.join(ASSETS, "scene.bin")
OUT = os.path.join(ASSETS, "rb22.glb")


def encode_image(path, name):
    """Return (mime, bytes) for one texture. Alpha textures stay PNG, the rest JPEG."""
    im = Image.open(path)
    mode = im.mode
    has_alpha = mode in ("RGBA", "LA") or (mode == "P" and "transparency" in im.info)
    if mode == "P":
        # Keep tiny palette textures as they are.
        if os.path.getsize(path) < 8192:
            with open(path, "rb") as f:
                return "image/png", f.read()
        im = im.convert("RGBA" if has_alpha else "RGB")
    if has_alpha:
        # Alpha decals: keep alpha, cap size.
        limit = 2048
        if max(im.size) > limit:
            im = im.resize((limit, limit), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, "PNG", optimize=True)
        return "image/png", buf.getvalue()
    im = im.convert("RGB")
    is_normal = "_normal" in name
    limit = 1024 if is_normal else 2048
    if max(im.size) > limit:
        im = im.resize((limit, limit), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=90 if is_normal else 86, optimize=True, progressive=True)
    return "image/jpeg", buf.getvalue()


def main():
    with open(GLTF, "r", encoding="utf-8") as f:
        g = json.load(f)
    with open(BIN, "rb") as f:
        bin_data = bytearray(f.read())

    images = g.get("images", [])
    for img in images:
        uri = img.pop("uri", None)
        if not uri:
            continue
        path = os.path.join(ASSETS, uri)
        mime, data = encode_image(path, os.path.basename(path))
        while len(bin_data) % 4:
            bin_data.append(0)
        view = {"buffer": 0, "byteOffset": len(bin_data), "byteLength": len(data)}
        g.setdefault("bufferViews", []).append(view)
        bin_data.extend(data)
        img["mimeType"] = mime
        img["bufferView"] = len(g["bufferViews"]) - 1
        print(f"  {os.path.basename(uri):44} -> {mime:10} {len(data)/1024:7.0f} KB")
    while len(bin_data) % 4:
        bin_data.append(0)

    g["buffers"] = [{"byteLength": len(bin_data)}]
    # metadata credit (kept inside the GLB as asset.extras)
    js = json.dumps(g, separators=(",", ":")).encode("utf-8")
    while len(js) % 4:
        js += b" "
    total = 12 + 8 + len(js) + 8 + len(bin_data)
    with open(OUT, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total))
        f.write(struct.pack("<I4s", len(js), b"JSON"))
        f.write(js)
        f.write(struct.pack("<I4s", len(bin_data), b"BIN\x00"))
        f.write(bin_data)
    print(f"rb22.glb: {total/1048576:.1f} MB  (geometries {len(bin_data)/1048576 - 0:.1f} MB incl textures)")


if __name__ == "__main__":
    sys.exit(main())
