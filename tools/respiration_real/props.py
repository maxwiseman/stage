"""The table, and the clay pot that stands on it.

    props.py SOURCES OUT

One unit is one metre. The middle of the table's top is the origin, and its long side runs along x. The pot
stands on y = 0.
"""
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"gpu"))
from scan import load
from write_glb import Glb, jpeg

THINGS = {"table": ("wooden_picnic_table", 1024), "pot": ("planter_pot_clay", 1024)}
TABLE = .7457


def main(source, out):
    glb = Glb(compact=True)
    for name, (folder, side) in THINGS.items():
        parts = []
        for k, (_, pictures, p, n, uv, tris) in enumerate(load(source, folder)):
            if name == "table":
                p, n = p@np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]])-[0, TABLE, 0], n@np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]])
            size = side*2 if name == "table" and k else side
            m = glb.material(f"{name} {k}", glb.image(jpeg(pictures["color"], size, 86)), glb.image(jpeg(pictures["normal"], size, 84)),
                             finish=glb.image(jpeg(pictures["finish"], side, 80)), rough=1, metal=1)
            parts.append((m, p, n, uv, tris, np.ones(len(p))))
        glb.node(name, parts)
    glb.save(out/"props.glb")


main(*map(Path, sys.argv[1:3]))
