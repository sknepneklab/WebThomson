# What is different from the Thomson Applet

Compared with commit `599154b` of <https://github.com/ccecka/Thomson>.

## The same

- Adding, removing and moving particles with the same keys and mouse buttons, also while a method runs.
- The colours of the defects: green for four neighbours, red for five, yellow for seven, purple for eight.
- Picking a scar with a double click, and turning its cap by 360° divided by the number of its sides.
- Adding particles on all edges or all faces, spirals, icosahedral crystals, and points pasted as text.
- The exponents 0 to 12, the sphere and the torus.
- The rule that adapts the step of the relaxation ("Auto").

## New

- FIRE and basin hopping.
- All methods also work on the torus. The applet offers four of them there.
- Comparison with the lowest known energies, and "show the lowest seen here".
- Undo, a tool to select a region, and tools that need no keys.
- Graphs, more quantities to colour by, export of tables, pictures for print.
- The page works on phones.

## Not here

- The database, as it was decided for this version, and with it the construction from stored caps, which reads them from there.

## Corrections

- **The force for *n* = 12.** In the applet it is divided by *r*¹³, which is the force for *n* = 11. It has to be *r*¹⁴ for a force written with the vector **r**. So for *n* = 12 the applet relaxes towards a minimum of another energy than the one it shows.
- **Forces have the factor *n*.** The applet leaves it out. That changes only the scale of the forces, not the minima.
- **Hard discs never overlap.** In "MC Anneal" the radius starts at 0 and gets its proper size only after some sweeps. Only neighbours in the triangulation are checked, and that is not brought up to date during a sweep. Here the discs start with the smallest distance there is, and all that could overlap are checked.
- **No explosion from a bad start.** No relaxation moves a particle by more than one distance between neighbours at once, and the step of the springs is limited too. A dense spiral still explodes, but at a speed that one can follow.
- **Exact energies at the end,** also with the tree. The Barnes–Hut relaxation of the applet uses approximate forces to the end.

## Done in another way

- The way to a regular cap. The applet lets a disc grow row by row. Here the lengths of the sides are calculated (see [How it works](how-it-works.md)).
- Temperatures and tolerances are in units that follow from the crystal, so the same number means the same for any *N* and any exponent.
