"""Trees for the far end of the garden, taken from the models of the Inertia (real) deck.

    trees.py INERTIA_MODELS OUT

They stand out of focus, so the plainest levels and small pictures are enough.
"""
import json
from pathlib import Path
import struct
import sys

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"gpu"))
from write_glb import Glb

KEEP = {"ash": ("a_mid", "a_mid_leaves"), "fir": ("a_mid", "a_mid_leaves", "b_mid", "b_mid_leaves"), "pine": ("a_mid", "a_mid_leaves")}


def main(models, out):
    glb = Glb()
    for tree, names in KEEP.items():
        data = (models/f"{tree}.glb").read_bytes()
        size = struct.unpack_from("<I", data, 12)[0]
        doc = json.loads(data[20:20+size])
        blob = data[28+size:]

        def view(i):
            v = doc["bufferViews"][i]
            return blob[v["byteOffset"]:v["byteOffset"]+v["byteLength"]]

        def read(i):
            a = doc["accessors"][i]
            return np.frombuffer(view(a["bufferView"]), {5126: np.float32, 5125: np.uint32, 5121: np.uint8}[a["componentType"]]).reshape(a["count"], -1)

        def picture(t):
            if t is None:
                return None
            image = doc["images"][doc["textures"][t["index"]]["source"]]
            small = cv2.imdecode(np.frombuffer(view(image["bufferView"]), np.uint8), cv2.IMREAD_UNCHANGED)
            small = cv2.resize(small, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
            kind = (".png", []) if small.shape[2] == 4 else (".jpg", [cv2.IMWRITE_JPEG_QUALITY, 80])
            return glb.image(cv2.imencode(kind[0], small, kind[1])[1].tobytes())
        made = {}
        for node in doc["nodes"]:
            if node["name"] not in names:
                continue
            parts = []
            for p in doc["meshes"][node["mesh"]]["primitives"]:
                k = p["material"]
                if k not in made:
                    m = doc["materials"][k]
                    pbr = m["pbrMetallicRoughness"]
                    made[k] = glb.material(f"{tree} {m['name']}", picture(pbr["baseColorTexture"]), picture(m.get("normalTexture")), pbr["baseColorFactor"][:3],
                                           pbr["roughnessFactor"], m.get("alphaCutoff", 0), **m["extras"])
                a = p["attributes"]
                parts.append((made[k], read(a["POSITION"]), read(a["NORMAL"]), read(a["TEXCOORD_0"]), read(p["indices"]).reshape(-1, 3), read(a["COLOR_0"])[:, 0]/255))
            glb.node(f"{tree}_{node['name']}", parts)
    glb.save(out/"trees.glb")


main(*map(Path, sys.argv[1:3]))
