"""Compile embedded GLB geometry once for both WebGPU hosts.

SGM1 is a directory of fixed-size float records followed by vertex, index and
image bytes. A model reference retains the root placement and local transforms
separately so a named part can be animated about its own pivot.
"""
import hashlib
import json
import math
from pathlib import Path
import struct
import sys
import tempfile


def key(text):
    h = 1469598103934665603
    for b in text.encode():
        h = ((h ^ b) * 16777) & 0xffffffffffff
    return ((h >> 20) ^ h) & 0xffffff or 1


def transform(node):
    if "matrix" in node:
        return [v for i, v in enumerate(node["matrix"]) if i % 4 != 3]
    x, y, z, w = node.get("rotation", (0, 0, 0, 1))
    a, b, c = node.get("scale", (1, 1, 1))
    return [a*(1-2*y*y-2*z*z), a*2*(x*y+z*w), a*2*(x*z-y*w),
            b*2*(x*y-z*w), b*(1-2*x*x-2*z*z), b*2*(y*z+x*w),
            c*2*(x*z+y*w), c*2*(y*z-x*w), c*(1-2*x*x-2*y*y),
            *node.get("translation", (0, 0, 0))]


def compose(a, b):
    return [sum(a[k*3+i]*b[j*3+k] for k in range(3)) + (a[9+i] if j == 3 else 0)
            for j in range(4) for i in range(3)]


def normals(points, indices):
    sums = [[0., 0., 0.] for _ in points]
    for i in range(0, len(indices), 3):
        tri = indices[i:i+3]
        a, b, c = (points[k] for k in tri)
        x, y, z = (b[j]-a[j] for j in range(3))
        u, v, w = (c[j]-a[j] for j in range(3))
        for k in tri:
            s = sums[k]
            s[0] += y*w-z*v
            s[1] += z*u-x*w
            s[2] += x*v-y*u
    return [tuple(v/(math.hypot(*s) or 1.) for v in s) for s in sums]


def compile_model(path, data):
    if len(data) < 28:
        raise ValueError(f"Incomplete GLB header in {path}")
    magic, version, length, size, kind = struct.unpack_from("<4sIII4s", data)
    if (magic, version, length, kind) != (b"glTF", 2, len(data), b"JSON"):
        raise ValueError(f"Invalid GLB header in {path}")
    if 28+size > length:
        raise ValueError(f"Incomplete GLB in {path}")
    count, kind = struct.unpack_from("<I4s", data, 20+size)
    if kind != b"BIN\0" or 28+size+count > length:
        raise ValueError(f"Invalid GLB binary chunk in {path}")
    doc = json.loads(data[20:20+size])
    blob = memoryview(data)[28+size:28+size+count]

    def view(index):
        v = doc["bufferViews"][index]
        start, n = v.get("byteOffset", 0), v["byteLength"]
        if v["buffer"] or start < 0 or n < 0 or start+n > len(blob):
            raise ValueError(f"Missing buffer in {path}")
        return blob[start:start+n]

    def read(index, types):
        a = doc["accessors"][index]
        if a["type"] not in types or "sparse" in a:
            raise ValueError(f"Invalid accessor in {path}")
        n = {"SCALAR":1, "VEC2":2, "VEC3":3, "VEC4":4}[a["type"]]
        fmt = {5121:"B", 5123:"H", 5125:"I", 5126:"f"}[a["componentType"]]
        row = struct.Struct("<"+fmt*n)
        offset, count = a.get("byteOffset", 0), a["count"]
        src = view(a["bufferView"])
        stride = doc["bufferViews"][a["bufferView"]].get("byteStride", row.size)
        if offset < 0 or stride < row.size or not 0 < count <= 2**24 or offset+(count-1)*stride+row.size > len(src):
            raise ValueError(f"Invalid vertex range in {path}")
        if stride == row.size:
            rows = row.iter_unpack(src[offset:offset+count*stride])
        else:
            rows = (row.unpack_from(src, offset+i*stride) for i in range(count))
        if a.get("normalized") and fmt != "f":
            scale = 1/((1 << (8*struct.calcsize(fmt)))-1)
            return [tuple(x*scale for x in r) for r in rows]
        return list(rows)

    def pieces(root, index, local, level):
        if level > 32:
            raise ValueError("GLB node nesting limit exceeded")
        node = doc["nodes"][index]
        for child in node.get("children", []):
            yield from pieces(root, child, compose(local, transform(doc["nodes"][child])), level+1)
        if "mesh" not in node:
            return
        for p in doc["meshes"][node["mesh"]]["primitives"]:
            if p.get("mode", 4) != 4:
                continue
            attrs = p["attributes"]
            pos = read(attrs["POSITION"], ["VEC3"])
            count = len(pos)
            ix = [v for v, in read(p["indices"], ["SCALAR"])] if "indices" in p else list(range(count))
            if not ix or len(ix)%3 or max(ix) >= count:
                raise ValueError(f"Invalid triangle indices in {path}")
            ns = read(attrs["NORMAL"], ["VEC3"]) if "NORMAL" in attrs else normals(pos, ix)
            colors = read(attrs["COLOR_0"], ["VEC3","VEC4"]) if "COLOR_0" in attrs else [(1,1,1,1)]*count
            mat = doc["materials"][p["material"]] if "material" in p else {}
            pbr = mat.get("pbrMetallicRoughness", {})
            color = pbr.get("baseColorFactor", [1,1,1,1]).copy()
            mode = mat.get("alphaMode", "OPAQUE")
            if mode == "OPAQUE":
                color[3] = 1
            cutoff = mat.get("alphaCutoff", .5) if mode == "MASK" else -1 if mode == "BLEND" else 0
            tex = pbr.get("baseColorTexture")
            pixels, flags = b"", 0
            uv = [(0,0)]*count
            if tex:
                uv = read(attrs["TEXCOORD_"+str(tex.get("texCoord",0))], ["VEC2"])
                texture = doc["textures"][tex["index"]]
                image = doc["images"][texture["source"]]
                if image["mimeType"] not in ("image/png", "image/jpeg"):
                    raise ValueError("Embed PNG or JPEG base color textures")
                pixels = view(image["bufferView"])
                sampler = doc["samplers"][texture["sampler"]] if "sampler" in texture else {}
                flags = int(sampler.get("magFilter")==9728)
                for bit, dim in [(1,"wrapS"), (3,"wrapT")]:
                    flags |= {10497:0,33071:1,33648:2}[sampler.get(dim,10497)] << bit
            if len(ns) != count or len(colors) != count or len(uv) != count:
                raise ValueError("Incomplete vertex attributes")
            ext = mat.get("extensions", {})
            glow = max(mat.get("emissiveFactor", [0]))*ext.get("KHR_materials_emissive_strength",{}).get("emissiveStrength",1)
            coat = ext.get("KHR_materials_clearcoat",{}).get("clearcoatFactor",0)
            vertices = bytearray(count*48)
            pack = struct.Struct("<12f").pack_into
            for i, (v,n,t,col) in enumerate(zip(pos,ns,uv,colors)):
                pack(vertices, i*48, *v,t[0],*n,t[1],*(col if len(col)==4 else (*col,1)))
            low = list(map(min,zip(*pos)))
            high = list(map(max,zip(*pos)))
            bounds = [(lo+hi)*.5 for lo,hi in zip(low,high)]+[math.dist(low,high)*.5]
            meta = [key(path), key(root.get("name","")), 0, int(bool(pixels)), *local, *transform(root),
                    *color, pbr.get("roughnessFactor",1), pbr.get("metallicFactor",1), glow, 0,
                    0, 0, coat, cutoff, *bounds]
            yield (meta, vertices, struct.pack(f"<{len(ix)}I",*ix), pixels, flags)

    for i in doc["scenes"][doc.get("scene",0)]["nodes"]:
        yield from pieces(doc["nodes"][i], i, transform({}), 0)


def bake(deck, cache):
    paths = sorted(p for p in deck.rglob("*") if p.suffix.lower()==".glb" and p.is_file()
                   and not p.is_symlink() and not any(s.startswith(".") or s in {"proposals","node_modules"}
                                                     for s in p.relative_to(deck).parts))
    if not paths:
        return None
    cache.mkdir(parents=True,exist_ok=True)
    digest = hashlib.sha256(Path(__file__).read_bytes() if not getattr(sys,"frozen",False) else b"SGM1")
    files = [(p.relative_to(deck).as_posix(),p.read_bytes()) for p in paths]
    for name,data in files:
        digest.update(name.encode()+b"\0"+hashlib.sha256(data).digest())
    dst = cache/(digest.hexdigest()+".sgm")
    if not dst.is_file():
        with tempfile.TemporaryDirectory(dir=cache) as work:
            temp = Path(work) / "models.sgm"
            with temp.open("wb") as out:
                out.write(b"SGM1")
                serial = 0
                for name,data in files:
                    before = serial
                    for meta,vs,ix,img,flags in compile_model(name,data):
                        serial += 1
                        if serial >= 1000000:
                            raise ValueError("Too many GLB parts in one deck")
                        meta[2] = -serial
                        if img:
                            meta[3] = -serial
                        out.write(struct.pack("<4I44f",len(vs),len(ix),len(img),flags,*meta))
                        out.write(vs)
                        out.write(ix)
                        out.write(img)
                        out.write(bytes(-len(img)%4))
                    if before == serial:
                        raise ValueError(f"No triangles in {name}")
            temp.replace(dst)
    return dst


if __name__ == "__main__":
    file = bake(Path(sys.argv[1]),Path(sys.argv[2]))
    Path(sys.argv[3]).write_text(str(file) if file else "")
