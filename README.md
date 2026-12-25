# WebThomson

How do particles that push each other away arrange on a sphere or a torus? This is the generalised Thomson problem, to explore in the browser. The page is called **Thomson Explorer**.

It is a new version of the **[Thomson Applet](https://github.com/ccecka/Thomson) by Cris Cecka**, which was written in Java. Browsers do not run Java any more, so the engine has been written anew in C++ and compiled to WebAssembly. The methods, the way to change a crystal with the mouse, the colours of the defects and many of the things to try come from the original.

**Try it:** <https://sknepneklab.github.io/WebThomson/>. Everything runs in your browser; nothing has to be installed.

## What it does

- **Surfaces:** a sphere, and a torus of any thickness.
- **Forces:** energies 1/*r*ⁿ for *n* = 1 to 12, and −ln *r*. Exact sums over all pairs, or the tree of Barnes and Hut for large systems. Up to 20,000 particles.
- **Changing the crystal by hand,** also while a method runs: add, remove and move particles with a click, select regions, pick a scar and turn it, put particles on all edges or faces, take everything back.
- **Defects:** the Delaunay triangulation is always up to date. Particles with four, five, seven and eight neighbours have the colours of the original.
- **Methods:** FIRE, relaxation, local relaxation, springs, relaxation with noise, Monte Carlo, growing hard discs, basin hopping, and a genetic algorithm.
- **Start:** at random, on a spiral, icosahedral (*m*, *n*), or your own points.
- **Lowest known energies** for 422 numbers of charges on a sphere, to compare with.
- **Picture:** triangulation, its dual, and colours for energy, strain, force, charge of a scar and distance, on the particles or on the surface. Pictures can be saved at three times the size of the screen.
- **Export:** points, triangles, neighbours, energies, the course of a run, and everything as one file that can be loaded again.
- **Examples** with a guide: small numbers, from 12 to 32 to 92, scars, icosahedral crystals, an exploding spiral, basin hopping, a genetic algorithm, melting, jammed discs, other forces, and the torus.

FIRE and basin hopping are new. The database of the original and what needs it (construction from caps) are not here. [What is different](notes/differences.md) has the details.

### With the mouse

| | |
|---|---|
| Drag | turn the picture |
| Right drag, wheel, two fingers | zoom |
| Shift + drag | move the picture |
| Shift + click | add a particle |
| Ctrl + click | take one out |
| Shift + Ctrl + drag | move a particle |
| Click, double click | select a particle, or the scar it belongs to |

The toolbar does the same without keys.

## Running the page on your own computer

```bash
python3 -m http.server -d docs 8000
```

Then open <http://localhost:8000>. Any web server will do, but opening `docs/index.html` as a file does not work, because browsers do not load modules that way. The compiled engine is in `docs/engine`, so this needs no build.

## Layout

| Folder | Contents |
|---|---|
| `engine/src` | The engine: surfaces, interactions, triangulation, scars, methods |
| `engine/bindings` | The JavaScript interface |
| `engine/tests` | Tests of the engine, run natively and as WebAssembly |
| `docs` | The page, ready for GitHub Pages: plain JavaScript modules, no framework, no library and no build step |
| `tests` | Tests of the physics against published values, and of the page |
| `tools` | Scripts to build and to test |
| `notes` | [How it works](notes/how-it-works.md), [what is different from the original](notes/differences.md), [how it was tested](notes/validation.md) |

## Building and testing

You need CMake 3.16, a C++17 compiler and Emscripten, and no library. With Emscripten activated (`source emsdk_env.sh`), this compiles the engine and puts it into `docs/engine`:

```bash
tools/build_web.sh
```

This builds everything and runs all tests:

```bash
tools/test_all.sh
```

## Credits

**The original:** Cris Cecka is the primary author of the [Thomson Applet](https://github.com/ccecka/Thomson). Parts are by Alan Middleton (scars and the caps around them, with Cris Cecka), Kevin Zielnicki (editor and database of caps) and Jimmy Zhu (Barnes–Hut tree). Its page also names Mark Bowick and Luca Giomi as contributors. That work was supported by NSF Grant ITR/DMR-0219292.

**This version:** Rastko Sknepnek, University of Dundee.

**Lowest known energies:** the table by David Wales and Sidika Ulker in the [Cambridge Cluster Database](https://www-wales.ch.cam.ac.uk/~wales/CCD/Thomson/table.html), and for the smallest and some large systems [Wikipedia](https://en.wikipedia.org/wiki/Thomson_problem) (CC BY-SA 4.0).

The Credits tab of the page and [the notes](notes/how-it-works.md) list the papers behind the methods.

## Licence

[MIT](LICENSE). It covers the code in this repository, which has been written anew. It does not cover the [Thomson Applet](https://github.com/ccecka/Thomson) by Cris Cecka, on which this version is based and whose repository names no licence, nor the table of energies, which comes from the sources above.
