# Behind a black hole

A nine-slide, interactive introduction to gravitational lensing. Run it from the repository root.

```sh
./stage present decks/lensing
```

Use Space or the right arrow to advance. The left arrow goes back. Press ⌘P to bring up presenter notes. The models run locally and both telescope images are included.

## Leading the demonstration

Allow about seven minutes, plus time for questions. Before advancing, have the audience vote on whether we can see gas on the far side of a black hole. Ask what could make the bright arch if all the gas lies in one plane.

| Slide | Try this |
| --- | --- |
| 1–2 · Disk | Let the camera rise. Point out the flat disk and ask which part emits light. |
| 3 · Ray | Drag the slider or hold A or D. Press L for a close pass that loops. Nudge it closer with A to see the ray fall in. |
| 4 · Two images | Follow the amber rays toward the observer, then the blue lines back. T hides or shows the apparent images. |
| 5 · Ring | Let the star center itself. Drag the slider through the middle, or hold A or D. Press C to align it again. |
| 6 · Euclid | Ask whether the faint ring belongs to the central galaxy. E reveals both distances. |
| 7 · Far side | Press B to turn bending off. Hold D to look down on the disk. Hold A to return to a grazing angle, then press B. Follow the blue half. |
| 8 · M87* | Ask what the orange color represents and why there is a shadow. |
| 9 · Vote | Press A or B to reveal both sources. Ask the audience to explain why seeing behind a black hole is consistent with the event horizon. |

R resets the active experiment. On the ring slide it leaves the star off center for a manual demonstration. The controls are also clickable in the audience window.

## What the models show

- The camera traces light around a nonrotating black hole. The side view uses the same [Schwarzschild light-ray equation](https://people.maths.bris.ac.uk/~macpd/gen_rel/snotes.pdf). In horizon-radius units, the inverse radius obeys `u'' = 1.5 u² − u`. The moving dots show direction along a path. Their speed has no physical time scale.
- The renderer checks the first three intersections of a ray with a thin disk. Color, brightness, gas motion and the background sky are illustrative. The blue overlay marks the far half of the disk. Switching to straight rays is a comparison with the bending term removed. [NASA’s illustrated guide](https://science.nasa.gov/universe/black-holes/anatomy/) explains why the far side appears above and below the shadow.
- The two-image diagram and ring use the [point-mass thin-lens model](https://phys.libretexts.org/Bookshelves/Astronomy__Cosmology/Big_Ideas_in_Cosmology_%28Coble_et_al.%29/12%3A_Gravitational_Lenses/12.02%3A_Lensing_by_Point_Masses). The diagram exaggerates the angles and rounds the bend near the lens. The telescope view maps each sky direction to a position on an enlarged star. A real galaxy has a more complicated mass distribution.

## Observations and credits

- [Euclid’s close-up of NGC 6505](https://www.esa.int/media/close-up-of-the-einstein-ring-around-galaxy-ngc-6505) · ESA/Euclid/Euclid Consortium/NASA, image processing by J.-C. Cuillandre, G. Anselmi and T. Li. [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/). The source TIFF is unchanged. The slides use a circular crop and optional labels. [ESA’s discovery article](https://www.esa.int/articles/about-us/directorates/science/euclid/euclid-discovers-a-stunning-einstein-ring) gives the two distances.
- [First image of M87*](https://www.eso.org/public/images/eso1907a/) · EHT Collaboration, released in 2019. The slides crop the published JPEG for framing. [ESO image credits and terms](https://www.eso.org/public/outreach/copyright/).
