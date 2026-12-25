# Inertia, photoreal

The [Inertia](../inertia) lesson in a forest at golden hour: the same slides, physics and controls, with scanned plants, a real 1938 truck and a captured sky. It shows what Stage's renderer can do on an ordinary deck. There are no shaders of its own here.

Run commands from the repository root. Before the first run, bake the sky once, as described in [Rebuilding the assets](#rebuilding-the-assets).

```sh
./stage check decks/inertia_real
STAGE_SHOT_SAMPLES=4 ./stage shot decks/inertia_real /tmp/a.png "go hook, wait 2.5"
./stage present decks/inertia_real
```

## Where things are

- [world.blood](world.blood) sets the light, exposure and haze, places the grass, and holds the truck and the duck. The camera's exposure opens up when it looks into the sun and closes when the sun is behind it. Above 38 m the haze thickens into a cloud, and above 105 m the sky goes black for the space slide.
- [forest.blood](forest.blood) grows the forest. A road is a `Way`, and everything else follows from it: banks, ruts, loose stones, puddles, and which plant stands in each square of ground. Plants come from a repeatable random number for their square, so nothing is stored. Add a road to `ways` and the forest makes room for it.
- `sunbeam` keeps strips of the wood clear so that the low sun reaches the road. Without them the whole road lies in shade.
- [course.blood](course.blood) has the words over the picture. `shade` lays a gradient from the top left behind white text.

## What makes the picture

All of these are settings of [`stage.World`, `stage.Mat` and `stage.Meadow`](../../sdk/scene.blood), described in [the rendering guide](../../docs/rendering.md#photoreal-scenes).

- **Surfaces** keep the color, relief, roughness and metal maps of their scans. `stage.skinned` lays such a material over roads and land.
- **Reflections** come from the scene itself. `surroundings` captures the trees and ground around the subject in every frame, so paint, chrome and rubber show the forest instead of open sky. Puddles, the pond and the ice are `mirror` surfaces.
- **Shade** is dark because `canopy` closes the sky wherever trees keep the sun out, and `far_shadows` follows trees far beyond the subject.
- **Light shafts** are measured through the shadow map of the trees.
- **Grass** is hundreds of thousands of blades, thinning with distance, with gaps, dry patches and flowers.

## Credits

The truck needs credit wherever the pictures are shown:

> ["1938 Vairogs V8 flatbed truck (Ford based)"](https://sketchfab.com/3d-models/1938-vairogs-v8-flatbed-truck-ford-based-1986239266ee44c788fd6effe4055704) by robinmikart / Libau Media, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Repainted, with its rails as a separate part.

Everything else is free to use without credit. From [Poly Haven](https://polyhaven.com/license) (CC0):

- Rubber Duck Toy by Plat251
- Fir Tree 01, Pine Tree 01, Fern 02 and Celandine 01 by Rob Tuytel and Rico Cilliers. Tree Small 02 by Rico Cilliers
- Rock Moss Set 01 by Kless Gyzen, Tree Stump 01 by Rob Tuytel, Dead Tree Trunk 02 by Jenelle van Heerden and Rico Cilliers
- Grass Path 3, Forest Ground 01, Snow 02 and Brown Leather by Rob Tuytel, Rocky Trail by Amal Kumar, Weathered Planks by Dario Barresi and Dimitrios Savva
- The sky, Rural Asphalt Road, by Alexander Scholten

The Earth is NASA's [Blue Marble](https://commons.wikimedia.org/wiki/File:Land_ocean_ice_cloud_hires.jpg), in the public domain. The ice, the seat, the seat belt and the stars were made for this deck.

## Rebuilding the assets

The models are in Git. The baked sky, `gpu/assets.stagepack`, is not, so make it once per checkout with Python, NumPy and opencv-python. It needs one 22 MB download:

```sh
SOURCES=.stage/sources/inertia_real
python3 tools/inertia_real/sources.py $SOURCES rural_asphalt_road
python3 tools/inertia_real/sky.py $SOURCES decks/inertia_real/gpu/assets.stagepack
```

`sources.py` downloads the originals and checks them against [pinned checksums](../../tools/inertia_real/sources.json). To rebuild the models too, install Blender 4.5 and meshoptimizer and fetch everything:

```sh
OUT=decks/inertia_real/models
python3 tools/inertia_real/sources.py $SOURCES
python3 tools/inertia_real/ice.py $SOURCES
python3 tools/inertia_real/trees.py $SOURCES $OUT        # ash, fir and pine, several minutes each
python3 tools/inertia_real/plants.py $SOURCES $OUT
for part in ground truck duck seat space; do blender -b -P tools/inertia_real/$part.py -- $SOURCES $OUT; done
```

Scans of millions of triangles become three levels of detail. `trees.py` groups the needles into clusters, draws the most typical clusters into one atlas and rebuilds each tree from bent cards.

## Known limits

- Distant trees are two crossed pictures. From straight above, during a flight, you can tell.
- The capture around the subject is taken from one point. A reflection is right near that point and drifts away from it.
- Water is a flat mirror. The duck and the truck make no waves.
