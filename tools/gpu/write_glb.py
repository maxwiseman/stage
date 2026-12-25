"""Write a GLB from numpy arrays. The model tools of the decks share it."""
import json
import struct

import cv2
import numpy as np


def unit(v):
    return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def jpeg(rgb, side, quality):
    if max(rgb.shape[:2]) > side:
        rgb = cv2.resize(rgb, (rgb.shape[1]*side//max(rgb.shape[:2]), rgb.shape[0]*side//max(rgb.shape[:2])), interpolation=cv2.INTER_AREA)
    return cv2.imencode(".jpg", rgb[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, quality])[1].tobytes()


class Glb:
    """`compact` stores positions, normals and indices in 16 and 8 bits, a third of the usual size."""
    def __init__(self, compact=False):
        self.compact = compact
        self.blob, self.views, self.accessors = bytearray(), [], []
        self.images, self.textures, self.materials, self.meshes, self.nodes, self.roots = [], [], [], [], [], []

    def view(self, data, stride=0):
        self.blob += bytes(-len(self.blob) % 4)
        self.views.append({"buffer": 0, "byteOffset": len(self.blob), "byteLength": len(data)} | ({"byteStride": stride} if stride else {}))
        self.blob += data
        return len(self.views)-1

    def array(self, x, kind, component, bounds=False, normalized=False):
        size = {"VEC2": 2, "VEC3": 3, "VEC4": 4, "SCALAR": 1}[kind]
        stride = 0
        if x.itemsize*size % 4 and kind != "SCALAR":
            # Vertices start on whole words.
            wide = 4//x.itemsize*-(-x.itemsize*size//4)
            x = np.hstack([x, np.zeros((len(x), wide-size), x.dtype)])
            stride = wide*x.itemsize
        entry = {"bufferView": self.view(x.tobytes(), stride), "componentType": component, "count": len(x), "type": kind}
        if bounds:
            entry |= {"min": x[:, :size].min(axis=0).tolist(), "max": x[:, :size].max(axis=0).tolist()}
        if normalized:
            entry["normalized"] = True
        self.accessors.append(entry)
        return len(self.accessors)-1

    def image(self, data):
        self.images.append({"bufferView": self.view(data), "mimeType": "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"})
        self.textures.append({"source": len(self.images)-1, "sampler": 0})
        return {"index": len(self.textures)-1}

    def material(self, name, color=None, normal=None, tint=(1, 1, 1), rough=.9, cut=0, finish=None, metal=0, coat=0, sided=True, **extras):
        """`finish` is one image with occlusion in red, roughness in green and metal in blue."""
        m = {"name": name, "doubleSided": sided, "extras": extras, "pbrMetallicRoughness": {"baseColorFactor": [*tint, 1], "roughnessFactor": rough, "metallicFactor": metal}}
        if color:
            m["pbrMetallicRoughness"]["baseColorTexture"] = color
        if normal:
            m["normalTexture"] = normal
        if finish:
            m["pbrMetallicRoughness"]["metallicRoughnessTexture"] = finish
            m["occlusionTexture"] = finish
        if coat:
            m["extensions"] = {"KHR_materials_clearcoat": {"clearcoatFactor": coat}}
        if cut:
            m |= {"alphaMode": "MASK", "alphaCutoff": cut}
        self.materials.append(m)
        return len(self.materials)-1

    def node(self, name, parts):
        """Each part is (material, points, normals, uvs or None, triangles, shade). `shade` is a grey, or a colour per point."""
        low = np.min([p.min(axis=0) for _, p, *_ in parts], axis=0)
        # One scale for all three, or the normals would need another.
        size = max((np.max([p.max(axis=0) for _, p, *_ in parts], axis=0)-low).max(), 1e-9)
        primitives = []
        for material, p, n, uv, tris, shade in (q for part in parts for q in (split(*part) if self.compact else [part])):
            shade = np.clip(shade, 0, 1)
            shade = (np.hstack([shade, np.ones((len(p), 1))]) if shade.ndim == 2 else shade[:, None]*[1, 1, 1, 0]+[0, 0, 0, 1])*255
            attributes = {}
            entry = {"material": material, "attributes": attributes}
            if self.compact:
                entry["indices"] = self.array(tris.ravel().astype(np.uint16), "SCALAR", 5123)
                attributes["POSITION"] = self.array(((p-low)/size*65535).round().astype(np.uint16), "VEC3", 5123, True, True)
                attributes["NORMAL"] = self.array((unit(n)*127).round().astype(np.int8), "VEC3", 5120, normalized=True)
            else:
                entry["indices"] = self.array(tris.ravel().astype(np.uint32), "SCALAR", 5125)
                attributes["POSITION"] = self.array(p.astype(np.float32), "VEC3", 5126, True)
                attributes["NORMAL"] = self.array(unit(n).astype(np.float32), "VEC3", 5126)
            if uv is not None:
                attributes["TEXCOORD_0"] = self.array(uv.astype(np.float32), "VEC2", 5126)
            attributes["COLOR_0"] = self.array(shade.round().astype(np.uint8), "VEC4", 5121, normalized=True)
            primitives.append(entry)
        self.meshes.append({"name": name, "primitives": primitives})
        if self.compact:
            # The scale back to units sits below the part, which keeps its own origin.
            self.nodes.append({"mesh": len(self.meshes)-1, "translation": low.tolist(), "scale": [size.item()]*3})
            self.nodes.append({"name": name, "children": [len(self.nodes)-1]})
        else:
            self.nodes.append({"name": name, "mesh": len(self.meshes)-1})
        self.roots.append(len(self.nodes)-1)
        print(f"  {name}: {[len(x[4]) for x in parts]} triangles")

    def save(self, path):
        doc = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": self.roots}], "nodes": self.nodes,
               "meshes": self.meshes, "materials": self.materials, "accessors": self.accessors, "bufferViews": self.views,
               "images": self.images, "textures": self.textures, "samplers": [{}], "buffers": [{"byteLength": len(self.blob)}]}
        if self.compact:
            doc |= {"extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"]}
        text = json.dumps(doc, separators=(",", ":")).encode()
        text += b" "*(-len(text) % 4)
        blob = bytes(self.blob)+bytes(-len(self.blob) % 4)
        path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 28+len(text)+len(blob), len(text), b"JSON")+text+struct.pack("<I4s", len(blob), b"BIN\0")+blob)
        print(f"{path}  {path.stat().st_size/1048576:.2f} MiB")


def split(material, p, n, uv, tris, shade):
    """Pieces small enough for 16-bit indices."""
    if len(p) <= 65535:
        yield material, p, n, uv, tris, shade
        return
    side = np.ptp(p, axis=0).argmax()
    order = np.argsort(p[tris].mean(axis=1)[:, side], kind="stable")
    for half in (order[:len(order)//2], order[len(order)//2:]):
        used, ix = np.unique(tris[half], return_inverse=True)
        yield from split(material, p[used], n[used], None if uv is None else uv[used], ix.reshape(-1, 3), shade[used])
