# Calculus in motion

An interactive 2D introduction to derivatives and definite integrals. Allow about 10 minutes. The audience needs only a little algebra and familiarity with reading a graph.

From the Stage repository root, run

```sh
./stage present decks/calculus
```

Use Space or the right arrow to advance and the left arrow to go back. The presenter window has the script, questions and answers. Press R to reset the active demo. P toggles a clean view for static captures and hides the controls.

## Presenting the drive

The car moves forward on a straight road for six seconds. Its distance in meters is the square of its time in seconds. The car drawing marks a position on a ruler, and its length is illustrative. The cover animation introduces the car before the timed example.

| Slide | Try it |
| --- | --- |
| 1 · Calculus in motion | Ask how a speedometer and an odometer are connected. |
| 2 · The drive | Press Reset and Play, or click the distance graph. Compare the distances at 1, 2 and 3 seconds. |
| 3 · Average speed | Read the rise and run between seconds 3 and 5. The car covers 16 meters in 2 seconds. |
| 4 · The limit | Drag the gap slider left, or press H to shrink the gap automatically. At zero the tangent gives the limiting speed. |
| 5 · The derivative | Press Simplify to cancel the squares, divide by the nonzero gap and take the limit. Pause or drag the slider to revisit a step. Press R to start over. |
| 6 · Slope and speed | Drag either graph, use the slider or hold A and D. Compare the tangent at the top with the speed below. |
| 7 · Estimating distance | Press D to double the number of intervals and A to halve it. Ask why every estimate falls short. |
| 8 · The integral | Scrub the endpoint back to 3 seconds. The triangle's area gives 9 meters. |
| 9 · The fundamental theorem | Change the end time with the slider or A and D. Compare the shaded area with the highlighted stretch of road. |
| 10 · Your turn | Invite a vote. Choose with 1, 2 or 3 and use R to clear the answer. |
| 11 · How fast? How far? | Ask how the same reasoning applies to a tank filling at a changing rate. |

The distance graph uses gold, the speed graph uses coral and accumulated distance is shaded in mint. All measurements use the same motion model. Because the car never reverses, speed and velocity along the road agree. For reversing motion the integral of velocity gives signed displacement.

## Check a worked example

The derivative slide uses [animated LaTeX](../../README.md#animated-latex). After editing [equations.tex](equations.tex), run `node tools/latex/build.mjs decks/calculus` from the repository root.

```sh
./stage check decks/calculus
./stage shot decks/calculus /tmp/calculus.png "go limit, wait 1, use shrink, wait 5"
```

The final frame should show a tangent at (3, 9) and an instantaneous speed of 6 m/s.
