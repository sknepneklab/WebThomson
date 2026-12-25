# How it works

## Overview

| Part | Where |
|---|---|
| Engine in C++, compiled to WebAssembly | `engine/src`, `engine/bindings` |
| Worker that runs it, so the page never freezes | `docs/js/worker.js` |
| State of the page | `docs/js/app.js`, settings in `docs/js/scene.js` |
| Picture | `docs/js/view` (WebGL 2 for everything in space, a 2D canvas for labels and tools) |
| Tools and panels | `docs/js/tools`, `docs/js/ui` |
| Examples | `docs/examples` |

After every frame the worker waits until the page has drawn it, so the two cannot drift apart. In each frame it makes as many steps as asked for, but not more than fit into about 40 ms.

## Surfaces

The sphere has the radius 1. On the torus the ring has the radius *R* = 1 and the tube *r* = *R*/ratio. Particles always stay on the surface: they are moved along the tangent plane and then projected back. All distances are straight lines through space.

## Units

Step lengths, temperatures and tolerances should mean the same for any number of particles and any exponent. They are given in units that follow from two neighbours in a perfect lattice:

- length: *a* = √(2*A* / (√3 *N*)), the distance between neighbours if the area *A* were covered by equal triangles,
- energy: *n* *a*⁻ⁿ, and 1 for the logarithm,
- force: this energy divided by *a*.

In these units a flat crystal of charges melts near *T* = 0.014. This follows from Γ = √(π*ρ*)/*T* ≈ 137, which was measured by Grimes and Adams. Energies on the page are plain sums of 1/*r*ⁿ, as in the literature.

## Neighbours and defects

On the sphere, the Delaunay triangulation is the convex hull of the points. It is built by adding one point after another.

On the torus, the points are first mapped to a plane so that angles are kept (a conformal map). There the torus is a rectangle that repeats itself. A strip of copies around it is triangulated, and one copy is kept. Two particles on a small torus can be neighbours twice, on both sides of the hole. The lists of neighbours allow this.

A particle with *z* neighbours has the charge 6 − *z*. The sum is 12 on the sphere and 0 on the torus. The tests check it all the time.

A **scar** is a connected set of particles that do not have six neighbours. The **cap** around it is found by collecting the scar and filling all dents until the border is a polygon with angles of 120° in the perfect lattice around it. Such a polygon has 6 − *Q* sides, where *Q* is the charge of the scar. Moving single sides outwards makes all of them equally long, if there is a solution. The cap is then regular: after a turn by 360° / (6 − *Q*) the border falls onto itself, and the inside can be turned without a mismatch.

## Methods

| Method | Name in the applet | Notes |
|---|---|---|
| FIRE | new | Bitzek et al. 2006, with the changes of Guénolé et al. 2020. Velocities stay in the tangent planes |
| Relaxation | Relaxation, Auto Relax, Barnes-Hut Relax | Steepest descent. The rule that adapts the step is that of the applet |
| Local relaxation | Local Relax | Forces only from particles a few steps away in the triangulation |
| Springs | Edge Springs | The edges of the triangulation want to have equal lengths |
| Relaxation with noise | Thermal Relax | A step downhill and then a random one, accepted by the rule of Metropolis |
| Monte Carlo | Local MC | One particle after the other, with the rule of Metropolis |
| Growing discs | MC Anneal | After Krauth: hard discs that move at random and grow when there is room |
| Basin hopping | new | Wales and Doye 1997 |
| Genetic algorithm | Genetic Alg | After Deaven and Ho: a child gets one half of each parent |

**Basin hopping** changes the crystal in three ways in turn: all particles move a little; a few with a high energy go to where there is room; or a cap of the sphere is turned against the rest (on the torus, one half of it). Then FIRE goes to the next minimum, roughly at first and precisely if it could be a new lowest one. Attempts are accepted by the rule of Metropolis, and the size of the shake adapts itself.

## Large systems

Sums over all pairs use the vector instructions of the processor. Above 4000 particles, "as it suits" takes the tree of Barnes and Hut until the forces that are left are of the size of its error, and then changes to exact sums. So the energy at the end is exact.

Times for one step of FIRE in a browser on a laptop:

| Particles | | Time |
|---|---|---|
| 100 | exact | 0.03 ms |
| 1000 | exact | 0.6 ms |
| 20,000 | tree, θ = 0.5 | 45 ms |

## Adding something

- **A method:** a class in `engine/src/methods.cpp` with `step()`, `finished()` and `message()`, and an entry in `METHODS` in `docs/js/scene.js`.
- **A tool:** an object in `docs/js/tools/index.js`. The comment at the top says what it can have.
- **An example:** a file in `docs/examples`, listed in `index.js`.
- **A graph:** an entry in `GRAPHS` in `docs/js/ui/graphs.js`.

## Papers

- J. J. Thomson, Phil. Mag. 7, 237 (1904), [doi:10.1080/14786440409463107](https://doi.org/10.1080/14786440409463107)
- Bowick, Cacciuto, Nelson, Travesset, Phys. Rev. Lett. 89, 185502 (2002), [doi:10.1103/PhysRevLett.89.185502](https://doi.org/10.1103/PhysRevLett.89.185502)
- Bitzek et al., Phys. Rev. Lett. 97, 170201 (2006), [doi:10.1103/PhysRevLett.97.170201](https://doi.org/10.1103/PhysRevLett.97.170201)
- Guénolé et al., Comput. Mater. Sci. 175, 109584 (2020), [doi:10.1016/j.commatsci.2020.109584](https://doi.org/10.1016/j.commatsci.2020.109584)
- Wales, Doye, J. Phys. Chem. A 101, 5111 (1997), [doi:10.1021/jp970984n](https://doi.org/10.1021/jp970984n)
- Deaven, Ho, Phys. Rev. Lett. 75, 288 (1995), [doi:10.1103/PhysRevLett.75.288](https://doi.org/10.1103/PhysRevLett.75.288)
- Metropolis et al., J. Chem. Phys. 21, 1087 (1953), [doi:10.1063/1.1699114](https://doi.org/10.1063/1.1699114)
- Krauth, Markov Processes Relat. Fields 8, 215 (2002)
- Barnes, Hut, Nature 324, 446 (1986), [doi:10.1038/324446a0](https://doi.org/10.1038/324446a0)
- Caspar, Klug, Cold Spring Harb. Symp. Quant. Biol. 27, 1 (1962), [doi:10.1101/SQB.1962.027.001.005](https://doi.org/10.1101/SQB.1962.027.001.005)
- Grimes, Adams, Phys. Rev. Lett. 42, 795 (1979), [doi:10.1103/PhysRevLett.42.795](https://doi.org/10.1103/PhysRevLett.42.795)
