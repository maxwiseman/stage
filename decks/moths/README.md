# Moth hunt

Natural selection as an 8-bit game, for high school biology. A student plays the bird and hunts moths on clean bark, then on sooty bark. Each new generation is bred from the moths that they missed.

```sh
./stage present decks/moths
```

## What is simulated

- **The hunt.** 24 moths, each with two copies of one gene. Dark is dominant. Moths land without regard to their color. After a hunt every young moth gets one random copy from each of two random survivors.
- **A hundred years of soot.** 240 moths with the same rules. A moth that stands out is 35% less likely to live long enough to breed, and one copy in 500 changes by accident. These two numbers are chosen to be easy to see and are not measurements.
- **Three parts.** The same population without mutation. Each switch takes out variation, inheritance or selection.

## Data

The last slide shows 18,255 peppered moths caught at Caldy Common, near Liverpool, from 1959 to 1998: Table 1 of B. S. Grant and C. A. Clarke, "An examination of intraseasonal variation in the incidence of melanism in peppered moths, *Biston betularia* (Geometridae)", *Journal of the Lepidopterists' Society* 53(3), 1999, pages 99 to 103. A test checks the total against the paper.

Birds do eat the moths that stand out: L. M. Cook, B. S. Grant, I. J. Saccheri and J. Mallet, ["Selective bird predation on the peppered moth: the last experiment of Michael Majerus"](https://doi.org/10.1098/rsbl.2011.1136), *Biology Letters* 8, 2012.
