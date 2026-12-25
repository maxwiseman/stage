# Respiration, photoreal

The [Respiration](../respiration) lesson with the same slides, controls and simulation, as if it had been filmed: a plant on a garden table through a day and a night, the inside of a leaf cell under a macro lens, a mitochondrion cut open, and the real proteins of the electron transport chain. There are no shaders of its own here.

Run commands from the repository root.

```sh
./stage check decks/respiration_real
STAGE_SHOT_SAMPLES=4 ./stage shot decks/respiration_real /tmp/a.png "go cell, wait 3"
./stage present decks/respiration_real
```

## Where things are

There are three depths, 1000 apart along x, and the camera dives from one to the next.

- [garden.blood](garden.blood) holds the plant, its tank of soil and the garden. `skies` lists seven captured skies by hour, and `light_at` fades between them, so the slider on the day slide moves a real sky. The tank is five panes of solid glass.
- [world.blood](world.blood) sets the light of each depth and places the cell, the mitochondrion, the matrix and the small molecules.
- [slides/chain.blood](slides/chain.blood) runs the membrane. Protons, electrons and ATP follow the simulation, and the rotor turns by the protons that have passed.
- [type.blood](type.blood) has the words. `scrim` lays shade behind them from the left and the top.

## What is real and what is not

- **Proteins** come from measured structures and share one scale, 4 nm to a unit on the chain slide. The path of the electrons through complex I follows its iron clusters. The enzymes of the Krebs cycle stand in their true order, but they do not form a ring in life.
- **The cell and the mitochondrion** are modelled, with sizes and colors chosen for teaching. The colors of all things too small to see are invented. The presenter's notes say where the picture simplifies.
- **The turbine** turns far more slowly than a real one.

## What makes the picture

All of these are settings described in [the rendering guide](../../docs/rendering.md#photoreal-scenes).

- **Light goes into things.** `Inside.soak` lets it pass through leaves, membranes and proteins, `glass` bends the view through the tank, the jars and the vacuole, and `wet` darkens the soil as the water rises.
- **A macro lens.** Each shot gives `view` the depth of the subject in front of and behind the aim point, including its movement. `Camera.focus_range` keeps that whole interval sharp. A blur of 42 softens the background beyond it.
- **Light from two sides.** The painted light in the cell and the mitochondrion is colored where the camera looks and plain behind the camera, so the background has a mood and the subject keeps its own colors.

## Credits

Everything is free to use without credit. From [Poly Haven](https://polyhaven.com/license) (CC0):

- Potted Plant 02 by Rico Cilliers, Wooden Picnic Table by Ulan Cabanilla, Planter Pot Clay by Amal Kumar
- Excavated Soil Wall and Farm Soil by Amal Kumar
- Seven Qwantani skies by Greg Zaal and Jarod Guest
- The trees are those of [the photoreal Inertia](../inertia_real/README.md#credits), by Rico Cilliers and Rob Tuytel

From the [Protein Data Bank](https://www.rcsb.org) (CC0):

| Where | Entries |
| --- | --- |
| Pumps | [7AR7](https://www.rcsb.org/structure/7AR7) complex I of thale cress, [7JRG](https://www.rcsb.org/structure/7JRG) complex III and [7JRO](https://www.rcsb.org/structure/7JRO) complex IV of mung bean |
| Turbine and ferry | [6ZPO](https://www.rcsb.org/structure/6ZPO) bovine ATP synthase, [1CCR](https://www.rcsb.org/structure/1CCR) rice cytochrome c |
| Krebs cycle, in order | [1CTS](https://www.rcsb.org/structure/1CTS), [7ACN](https://www.rcsb.org/structure/7ACN), [6KDF](https://www.rcsb.org/structure/6KDF), [2JGD](https://www.rcsb.org/structure/2JGD), [1CQI](https://www.rcsb.org/structure/1CQI), [1ZOY](https://www.rcsb.org/structure/1ZOY), [1FUO](https://www.rcsb.org/structure/1FUO), [1MLD](https://www.rcsb.org/structure/1MLD), and [1NI4](https://www.rcsb.org/structure/1NI4) at the gate |

The Krebs enzymes come from several animals and bacteria, because few have been measured in plants.

## Rebuilding the assets

The models and the baked light, `gpu/assets.stagepack`, are in Git, so this is only needed to change them. To bake the light again, use Python with NumPy and opencv-python. It needs a 29 MB download:

```sh
SOURCES=.stage/sources/respiration_real
python3 tools/respiration_real/sources.py $SOURCES qwantani_{moon_noon,dawn,sunrise,morning,noon,late_afternoon,sunset}_puresky
python3 tools/respiration_real/sky.py $SOURCES decks/respiration_real/gpu/assets.stagepack
```

To rebuild the models too, install meshoptimizer and fetch everything:

```sh
OUT=decks/respiration_real/models
python3 tools/respiration_real/sources.py $SOURCES
for part in soil plant props proteins; do python3 tools/respiration_real/$part.py $SOURCES $OUT; done
python3 tools/respiration_real/trees.py decks/inertia_real/models $OUT
for part in cell mito; do python3 tools/respiration_real/$part.py $OUT; done
```

`cell.py` and `mito.py` shape a block of numbers and turn it into a mesh, with nothing but NumPy. `proteins.py` does the same with the atoms of a structure. It finds the membrane by looking for the slab with the most oily amino acids.

## Known limits

- The browser version downloads about 140 MB, most of it meshes.
- Glass shows what is behind it on the screen. It cannot show what is out of the picture, or other glass.
