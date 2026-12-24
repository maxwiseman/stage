# Calculus in motion · Red edition

An interactive 2D introduction to derivatives and definite integrals. Allow about 10 minutes. The audience needs only a little algebra and familiarity with reading a graph.

From the Stage repository root, run

```sh
./stage present decks/calculus_forge
```

Use Space or the right arrow to advance and the left arrow to go back. The presenter window has the script, questions and answers. Press R to reset the active demo. P swaps the controls for worked examples and pauses input to the demos. Press P again to restore the controls.

## The display

On the opening and closing slides, red light traces a parabola. During the lesson it moves to the edges of the screen. A second Metal shader lights the area under the speed graph between the selected times. Run the live deck on macOS.

## Presenting the drive

The car moves forward on a straight road for six seconds. Its distance in meters is the square of its time in seconds. The center of the car marks the distance on a ruler.

| Slide | Try it |
| --- | --- |
| 1 · Calculus in motion | Ask how a speedometer and an odometer are connected. |
| 2 · The drive | Press Reset and Play, or click the distance graph. Compare the distances at 1, 2 and 3 seconds. |
| 3 · Average speed | Read the rise and run between seconds 3 and 5. The car covers 16 meters in 2 seconds. |
| 4 · The limit | Drag the gap slider left, or press H to shrink the gap automatically. At zero the tangent gives the limiting speed. |
| 5 · The derivative | Cancel the common factor while the gap is nonzero. Then take the limit. |
| 6 · Slope and speed | Drag either graph, use the slider or hold A and D. Compare the tangent on the left with the speed on the right. |
| 7 · Estimating distance | Press D to double the number of intervals and A to halve it. Ask why every estimate falls short. |
| 8 · The integral | Scrub the endpoint back to 3 seconds. The triangle's area gives 9 meters. |
| 9 · The fundamental theorem | Change the end time with the slider or A and D. Compare the shaded area with the highlighted stretch of road. |
| 10 · Your turn | Invite a vote. Choose with 1, 2 or 3 and use R to clear the answer. |
| 11 · How fast? How far? | Ask how the same reasoning applies to a tank filling at a changing rate. |

The distance curve is white. The tangent, speed graph and accumulated area use red. All measurements use the same motion model. Because the car never reverses, speed and velocity along the road agree. For reversing motion the integral of velocity gives signed displacement.

## Check a worked example

```sh
./stage check decks/calculus_forge
./stage shot decks/calculus_forge /tmp/calculus.png "go limit, wait 1, use shrink, wait 5"
```

The final frame should show a tangent at (3, 9) and an instantaneous speed of 6 m/s.
