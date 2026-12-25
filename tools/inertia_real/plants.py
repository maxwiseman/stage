"""Ferns, flowers, stones and dead wood for the floor of the forest.

    plants.py CACHE OUT

Every plant is a named part, scaled to life size and standing on its origin.
"""
from pathlib import Path
import sys

import numpy as np

import trees

# Source, texture size, triangles for each part, and whether it is a leaf.
PLANTS = [("fern", "fern_02", 1024, 2400, True), ("flower", "celandine_01", 512, 700, True), ("rock", "rock_moss_set_01", 1024, 1400, False),
          ("stump", "tree_stump_01", 1024, 3000, False), ("log", "dead_tree_trunk_02", 1024, 3600, False)]


def main(folder, out):
    glb = trees.Glb()
    for name, source, side, limit, leaf in PLANTS:
        nodes, images = trees.load(folder, source)
        made = {}
        for k, node in enumerate(sorted(nodes)):
            parts = []
            for m, p, n, uv, t in nodes[node]:
                if m not in made:
                    color, normal = (glb.image(trees.jpeg(x, side, q)) for x, q in zip(images[m], (86, 82)))
                    made[m] = glb.material(m, color, normal, rough=.55 if leaf else .9, cut=.5 if leaf else 0,
                                           **(dict(soft=.8, sway=1) if leaf else {}))
                low, high = p.min(axis=0), p.max(axis=0)
                p = p-np.array([(low[0]+high[0])*.5, 0 if leaf else low[1], (low[2]+high[2])*.5])
                p, n, uv, t = trees.simplify(p, n, uv, t, limit)
                # Leaves near the root sit in the shade of the others.
                shade = .3+.7*np.clip(p[:, 1]/p[:, 1].max()*1.6, 0, 1) if leaf else np.ones(len(p))
                parts.append((made[m], p, n, uv, t, shade))
            glb.node(f"{name}{k}", parts)
    glb.save(out/"plants.glb")


main(*map(Path, sys.argv[1:3]))
