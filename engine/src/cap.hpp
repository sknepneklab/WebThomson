/* This file is part of WebThomson. Scars and the caps around them, after LatticeDisk.java of the Thomson Applet by Cris Cecka and Alan Middleton. */

#pragma once

#include <vector>

#include "triangulation.hpp"

/** A scar and the piece of the perfect lattice around it. If its corners can be made all alike, the border falls onto itself when it
 *  is turned by 360 / sides degrees. The inside can then be turned without a mismatch, which often leads to another minimum. */
struct Cap
{
  std::vector<int> inside, border;                                               //!< the border goes around counterclockwise
  int sides = 0;                                                                 //!< six minus the charge of the scar
  bool regular = false;                                                          //!< all sides have the same length
  bool empty() const { return inside.empty(); }
};

//! start has to be a particle without six neighbours, or next to one.
Cap cap_around(const Triangulation& t, int start);
