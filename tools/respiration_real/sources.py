"""The free source files of the photoreal Respiration deck. See tools/gpu/sources.py for how to run this.

All of it is CC0: scans and skies from Poly Haven, and structures of proteins from the Protein Data Bank.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"gpu"))
import sources

MODELS = {"potted_plant_02": "2k", "wooden_picnic_table": "2k", "planter_pot_clay": "1k"}
TEXTURES = {"excavated_soil_wall": "2k", "farm_soil": "2k"}
SKIES = {f"qwantani_{time}_puresky": "2k" for time in
         ("moon_noon", "dawn", "sunrise", "morning", "noon", "late_afternoon", "sunset")}
# Arabidopsis complex I, mung bean complexes III and IV, bovine ATP synthase, rice cytochrome c.
PROTEINS = ["7ar7", "7jrg", "7jro", "6zpo", "1ccr"]
# The enzymes of the Krebs cycle in order from citrate synthase, and the first one of the pyruvate dehydrogenase at the gate.
CYCLE = ["1cts", "7acn", "6kdf", "2jgd", "1cqi", "1zoy", "1fuo", "1mld", "1ni4"]

if __name__ == "__main__":
    sources.main(Path(__file__).with_name("sources.json"), MODELS, TEXTURES, SKIES, {
        "heights": ["excavated_soil_wall", "farm_soil"],
        "files": {f"proteins/{name}.cif.gz": f"https://files.rcsb.org/download/{name}.cif.gz" for name in PROTEINS}
        | {f"proteins/{name}.cif.gz": f"https://files.rcsb.org/download/{name}-assembly1.cif.gz" for name in CYCLE},
    })
