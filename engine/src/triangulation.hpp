/* This file is part of WebThomson. Delaunay triangulations of the sphere and the torus. */

#pragma once

#include <array>
#include <vector>

#include "surface.hpp"

struct Triangulation
{
  std::vector<std::array<int, 3>> triangles;                                     //!< counterclockwise, seen from outside
  Points centres;                                                                //!< of the circle through the corners of each triangle, on the surface
  std::vector<int> start;                                                        //!< neighbours of particle i are at start[i] ... start[i + 1] - 1
  std::vector<int> neighbours, faces;                                            //!< counterclockwise; faces[k] is the triangle between neighbours k and k + 1
  bool complete = false;                                                         //!< does it cover the whole surface?

  int size() const { return static_cast<int>(start.size()) - 1; }
  int degree(int i) const { return start[i + 1] - start[i]; }

  //! The sum of 6 - (number of neighbours) over a connected set of particles that do not have six neighbours, for each of its particles. label: which set, or -1
  std::vector<int> scars(std::vector<int>* label = nullptr) const;
};

Triangulation triangulate(const Surface& surface, const Points& r);
