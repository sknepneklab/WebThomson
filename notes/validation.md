# How it was tested

`tools/test_all.sh` builds everything and runs all tests. Once everything is built, the tests take about ten seconds.

## The engine, natively and as WebAssembly

`engine/tests/test_engine.cpp` checks, among other things:

- **Forces** against numerical derivatives of the energy, for all exponents.
- **The tree** against exact sums. With θ = 0.5 the error of the forces is about 0.1%.
- **Triangulations:** no particle lies inside the circle around a triangle, and the charges add up, for spheres and for tori with ratios from 1.05 up, with few and with many particles.
- **Caps:** regular ones fit again after a turn.
- **Methods:** the minimisers end where no force is left, and the searches find known minima.

## Against published values

`tests/physics.mjs` compares with energies of the Cambridge Cluster Database:

| | Result |
|---|---|
| *N* = 2 to 15, random starts | always the lowest known energy, to 10⁻⁷ |
| *N* = 16 | two minima, 92.9117 and 92.9204 |
| Icosahedral (1,0), (1,1), (2,1), (2,2), (3,1), (3,2), (4,1), (3,3), (4,2), (4,3), (5,2) | the lowest known energies, up to 392 particles |
| Icosahedral (2,0), (3,0), (4,0), (5,0), (6,0), (4,4) | above the lowest known |
| Basin hopping, 14 numbers from 20 to 150 | the lowest known energy each time |
| Genetic algorithm, *N* = 30, 60, 100 | the lowest known energy each time |

Also:

- The table itself: all 422 energies lie on a smooth curve, *E* ≈ *N*²/2 − 0.55 *N*^1.5, so there are no slips from copying. Where two sources give an energy for the same *N*, they agree to 10⁻⁶.
- Jammed discs reach the best packings, which are proved: a smallest distance of 1.05146 for 12 discs and 0.74421 for 24.
- The charges add up to 12 on the sphere and 0 on the torus at every moment of a run.
- On a torus with *R*/*r* = 1.8, charges crowd on the outer half (85%). For *n* = 12 they cover the surface evenly (68% on the outer half, which has 68% of the area).
- A crystal of 362 charges keeps its order at *T* = 0.005 and is full of defects at *T* = 0.02.

## The page

`tests/page.mjs` runs the worker without a browser: all examples and the settings of all buttons in the guide, every method on both surfaces, adding, removing and moving particles before and during a run, undo, scars, saving and loading, and what has to be refused.

In a browser the following was tried by hand and with scripts: all tools and keys, all tabs, saving of pictures and tables, light and dark colours, and the layout for wide and narrow screens and for a phone. This was done in Chromium only.
