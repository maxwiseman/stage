"""Compile embedded GLB geometry once for both WebGPU hosts.

SGM2 is a stream of records, each with four header words. Images (1) keep
their original PNG or JPEG bytes and are stored once however many materials
share them. Sets (2) name the base color, normal and finish image of a
material. Parts (3) hold a fixed-size float row, then vertices and indices. A
part retains the root placement and local transforms separately so a named
part can be animated about its own pivot.
"""
from array import array
import hashlib
from itertools import repeat
import json
import math
from pathlib import Path
import struct
import sys
import tempfile

if __package__:
    from .asset_io import file_digest, source_files
else:
    from asset_io import file_digest, source_files


# Image flags shared with the scene adapters. The low bits hold the sampler.
LINEAR, MIPS = 32, 64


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

    def read(index, types, expected=None):
        a = doc["accessors"][index]
        if a["type"] not in types or "sparse" in a:
            raise ValueError(f"Invalid accessor in {path}")
        n = {"SCALAR":1, "VEC2":2, "VEC3":3, "VEC4":4}[a["type"]]
        fmt = {5120:"b", 5121:"B", 5122:"h", 5123:"H", 5125:"I", 5126:"f"}[a["componentType"]]
        row = struct.Struct("<"+fmt*n)
        offset, count = a.get("byteOffset", 0), a["count"]
        src = view(a["bufferView"])
        stride = doc["bufferViews"][a["bufferView"]].get("byteStride", row.size)
        if offset < 0 or stride < row.size or not 0 < count <= 2**24 or offset+(count-1)*stride+row.size > len(src):
            raise ValueError(f"Invalid vertex range in {path}")
        if expected is not None and count != expected:
            raise ValueError("Incomplete vertex attributes")
        end = offset + count*stride
        # The only scalars are triangle indices. Widen packed data directly
        # into the renderer's uint32 array without a list of Python tuples.
        if n == 1:
            if a.get("normalized") or fmt == "f":
                raise ValueError(f"Invalid triangle indices in {path}")
            if sys.byteorder == "little" and stride == row.size:
                return array("I", src[offset:end].cast(fmt))
        if end <= len(src):
            # Compact meshes pad short attributes to four-byte boundaries.
            if stride > row.size:
                row = struct.Struct(row.format + f"{stride-row.size}x")
            rows = row.iter_unpack(src[offset:end])
        else:
            # An interleaved attribute may end without trailing padding.
            rows = (row.unpack_from(src, offset+i*stride) for i in range(count))
        if n == 1:
            return array("I", (v for v, in rows))
        if a.get("normalized") and fmt != "f":
            scale = 1/((1 << (8*struct.calcsize(fmt)-fmt.islower()))-1)
            if n == 3:
                return ((x*scale,y*scale,z*scale) for x,y,z in rows)
            if n == 4:
                return ((x*scale,y*scale,z*scale,w*scale) for x,y,z,w in rows)
            return ((x*scale,y*scale) for x,y in rows)
        return rows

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
            count = doc["accessors"][attrs["POSITION"]]["count"]
            ix = read(p["indices"], ["SCALAR"]) if "indices" in p else array("I", range(count))
            if not ix or len(ix)%3 or max(ix) >= count:
                raise ValueError(f"Invalid triangle indices in {path}")
            # Stream attributes straight into the vertex buffer. Only generated
            # normals need random access to the positions of each triangle.
            if "NORMAL" in attrs:
                ns = read(attrs["NORMAL"], ["VEC3"], count)
            else:
                pos = list(pos)
                ns = normals(pos, ix)
            colors = read(attrs["COLOR_0"], ["VEC3","VEC4"], count) if "COLOR_0" in attrs else repeat((1,1,1,1))
            mat = doc["materials"][p["material"]] if "material" in p else {}
            pbr = mat.get("pbrMetallicRoughness", {})
            color = pbr.get("baseColorFactor", [1,1,1,1]).copy()
            mode = mat.get("alphaMode", "OPAQUE")
            if mode == "OPAQUE":
                color[3] = 1
            cutoff = mat.get("alphaCutoff", .5) if mode == "MASK" else -1 if mode == "BLEND" else 0
            bump, occlusion = mat.get("normalTexture"), mat.get("occlusionTexture")
            slots = [pbr.get("baseColorTexture"), bump, pbr.get("metallicRoughnessTexture") or occlusion]
            maps, channel, uv = [], None, repeat((0,0))
            for k, tex in enumerate(slots):
                if not tex:
                    maps.append(None)
                    continue
                if channel not in (None, tex.get("texCoord",0)):
                    raise ValueError(f"Use one UV map for every texture of {mat.get('name')} in {path}")
                channel = tex.get("texCoord",0)
                texture = doc["textures"][tex["index"]]
                image = doc["images"][texture["source"]]
                if image["mimeType"] not in ("image/png", "image/jpeg"):
                    raise ValueError(f"Embed PNG or JPEG textures in {path}")
                sampler = doc["samplers"][texture["sampler"]] if "sampler" in texture else {}
                flags = MIPS | (LINEAR if k else 0) | int(sampler.get("magFilter")==9728)
                for bit, dim in [(1,"wrapS"), (3,"wrapT")]:
                    flags |= {10497:0,33071:1,33648:2}[sampler.get(dim,10497)] << bit
                maps.append((bytes(view(image["bufferView"])), flags))
            if channel is not None:
                uv = read(attrs[f"TEXCOORD_{channel}"], ["VEC2"], count)
            # Occlusion shares the red channel of the roughness and metal map.
            shared = occlusion and doc["textures"][occlusion["index"]]["source"] == doc["textures"][slots[2]["index"]]["source"]
            ext = mat.get("extensions", {})
            glow = max(mat.get("emissiveFactor", [0]))*ext.get("KHR_materials_emissive_strength",{}).get("emissiveStrength",1)
            coat = ext.get("KHR_materials_clearcoat",{}).get("clearcoatFactor",0)
            vertices = bytearray(count*48)
            pack = struct.Struct("<12f").pack_into
            low, high = [math.inf]*3, [-math.inf]*3
            for i, ((x,y,z),n,t,col) in enumerate(zip(pos,ns,uv,colors)):
                pack(vertices, i*48, x,y,z,t[0], n[0],n[1],n[2],t[1],
                     col[0],col[1],col[2],col[3] if len(col)==4 else 1)
                if x < low[0]: low[0] = x
                if y < low[1]: low[1] = y
                if z < low[2]: low[2] = z
                if x > high[0]: high[0] = x
                if y > high[1]: high[1] = y
                if z > high[2]: high[2] = z
            bounds = [(lo+hi)*.5 for lo,hi in zip(low,high)]+[math.dist(low,high)*.5]
            # Custom properties of a material: light through leaves, and wind.
            extra = mat.get("extras", {})
            meta = [key(path), key(root.get("name","")), 0, 0, *local, *transform(root),
                    *color, pbr.get("roughnessFactor",1), pbr.get("metallicFactor",1), glow, 0,
                    0, extra.get("soft",0), coat, cutoff, *bounds,
                    bump.get("scale",1) if bump else 1, extra.get("sway",0),
                    occlusion.get("strength",1) if shared else 0, 0]
            if sys.byteorder != "little":
                ix.byteswap()
            yield (meta, vertices, memoryview(ix).cast("B"), maps)

    for i in doc["scenes"][doc.get("scene",0)]["nodes"]:
        yield from pieces(doc["nodes"][i], i, transform({}), 0)
    # The recursive pieces closure can outlive this model until the next GC.
    blob.release()


def bake(deck, cache):
    paths = sorted(source_files(deck, {".glb"}))
    if not paths:
        return None
    cache.mkdir(parents=True,exist_ok=True)
    digest = hashlib.sha256(Path(__file__).read_bytes() if not getattr(sys,"frozen",False) else b"SGM2")
    files = [(p.relative_to(deck).as_posix(),file_digest(p)) for p in paths]
    for name,checksum in files:
        digest.update(name.encode()+b"\0"+checksum)
    dst = cache/(digest.hexdigest()+".sgm")
    if not dst.is_file():
        with tempfile.TemporaryDirectory(dir=cache) as work:
            temp = Path(work) / "models.sgm"
            with temp.open("wb") as out:
                out.write(b"SGM2")
                serial = 0
                images, sets = {}, {}
                for name,checksum in files:
                    data = (deck / name).read_bytes()
                    if hashlib.sha256(data).digest() != checksum:
                        raise ValueError(f"Model changed during compilation: {name}")
                    before = serial
                    for meta,vs,ix,maps in compile_model(name,data):
                        serial += 1
                        if serial >= 1000000:
                            raise ValueError("Too many GLB parts in one deck")
                        meta[2] = -serial
                        for pixels, flags in filter(None,maps):
                            if (pixels, flags) not in images:
                                images[pixels, flags] = len(images)+1
                                out.write(struct.pack("<4I",1,len(pixels),flags,0))
                                out.write(pixels)
                                out.write(bytes(-len(pixels)%4))
                        chosen = tuple(images[m] if m else 0 for m in maps)
                        if any(chosen):
                            if chosen not in sets:
                                sets[chosen] = len(sets)+1
                                out.write(struct.pack("<4I",2,*chosen))
                            meta[3] = -sets[chosen]
                        out.write(struct.pack("<4I48f",3,len(vs),len(ix),0,*meta))
                        out.write(vs)
                        out.write(ix)
                    if before == serial:
                        raise ValueError(f"No triangles in {name}")
                    del data
            temp.replace(dst)
    return dst


if __name__ == "__main__":
    file = bake(Path(sys.argv[1]),Path(sys.argv[2]))
    Path(sys.argv[3]).write_text(str(file) if file else "")
