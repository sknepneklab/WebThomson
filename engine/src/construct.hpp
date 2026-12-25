/* This file is part of WebThomson. Icosahedral configurations, after SphereIco.java of the Thomson Applet by Cris Cecka. */

#pragma once

#include "vec3.hpp"

/** The configuration (m, n) of Caspar and Klug with 10 (m^2 + mn + n^2) + 2 points on a sphere: a triangular lattice on the
 *  faces of an icosahedron, where m steps along one direction of the lattice and n along the next lead from corner to corner. */
Points icosahedral(int m, int n);
