"""The free source files of the photoreal Inertia deck. See tools/gpu/sources.py for how to run this.

Everything here is free to use without credit except the truck, which is CC BY 4.0. See the deck's README.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"gpu"))
import sources

MODELS = {"rubber_duck_toy": "2k", "fir_tree_01": "1k", "pine_tree_01": "1k", "tree_small_02": "1k", "fern_02": "1k",
          "celandine_01": "1k", "rock_moss_set_01": "1k", "tree_stump_01": "1k", "dead_tree_trunk_02": "1k"}
TEXTURES = {"grass_path_3": "2k", "forrest_ground_01": "2k", "rocky_trail": "1k", "snow_02": "1k", "weathered_planks": "1k", "brown_leather": "1k"}
SKIES = {"rural_asphalt_road": "4k"}

if __name__ == "__main__":
    sources.main(Path(__file__).with_name("sources.json"), MODELS, TEXTURES, SKIES)
