"""Read a scan from Poly Haven without Blender."""
import json

import cv2
import numpy as np


def load(folder, name):
    """Yields the name, pictures, points, normals, UVs and triangles of every mesh."""
    folder = folder/name
    doc = json.loads((folder/f"{name}.gltf").read_text())
    blob = (folder/doc["buffers"][0]["uri"]).read_bytes()

    def read(i):
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        kind = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        return np.frombuffer(blob, kind, a["count"]*n, v.get("byteOffset", 0)+a.get("byteOffset", 0)).reshape(-1, n)
    for node in doc["nodes"]:
        if "mesh" not in node:
            continue
        shift = np.array(node.get("translation", (0, 0, 0)))
        for p in doc["meshes"][node["mesh"]]["primitives"]:
            m = doc["materials"][p["material"]]
            pictures = {}
            for slot, t in (("color", m["pbrMetallicRoughness"].get("baseColorTexture")), ("finish", m["pbrMetallicRoughness"].get("metallicRoughnessTexture")), ("normal", m.get("normalTexture"))):
                if t:
                    pictures[slot] = cv2.imread(str(folder/doc["images"][doc["textures"][t["index"]]["source"]]["uri"]))[..., ::-1]
            a = p["attributes"]
            yield node["name"], pictures, read(a["POSITION"]).astype(float)+shift, read(a["NORMAL"]).astype(float), read(a["TEXCOORD_0"]).astype(float), read(p["indices"]).reshape(-1, 3).astype(np.int64)
