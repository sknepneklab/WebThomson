/* This file is part of WebThomson. Particles, the surface they live on, and how they push each other. */

#pragma once

#include "interaction.hpp"
#include "random.hpp"
#include "surface.hpp"
#include "triangulation.hpp"

struct System
{
  enum class Sum { EXACT, TREE, AUTOMATIC };
  static constexpr int MANY = 4000;                                              //!< AUTOMATIC starts with the tree if there are more particles

  Surface surface = Surface::sphere();
  Interaction pot;
  Points r;
  Random rng;

  Sum sum = Sum::AUTOMATIC;
  double theta = 0.5;                                                            //!< opening angle of the tree
  bool refined = false;                                                          //!< AUTOMATIC has changed to exact sums

  int size() const { return static_cast<int>(r.size()); }
  bool approximate() const { return size() > 8 && (sum == Sum::TREE || (sum == Sum::AUTOMATIC && !refined && size() > MANY)); }

  double spacing() const { return surface.spacing(size()); }
  //! Energy and force between two neighbours, as units in which all temperatures and tolerances are given
  double unit_energy() const { return pot.power == 0 ? 1 : pot.power * std::pow(spacing(), -pot.power); }
  double unit_force() const { return unit_energy() / spacing(); }

  void forces(const Points& at, Points& f)
  {
    if (approximate()) pot.tree(at, theta, &f, nullptr);
    else pot.all_pairs(at, &f, nullptr, false);
  }
  double energy(const Points& at) { return approximate() ? pot.tree(at, theta, nullptr, nullptr) : pot.all_pairs(at, nullptr, nullptr); }
};
