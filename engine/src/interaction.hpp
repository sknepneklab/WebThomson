/* This file is part of WebThomson. Forces and energies, after Potential.java and Octree.java of the Thomson Applet. */

#pragma once

#include <cstdint>
#include <vector>

#include "vec3.hpp"

/** Every pair of particles has the energy 1/r^n, or -ln r for n = 0. The force is minus its gradient. */
class Interaction
{
public:
  static constexpr int most = 12;                                                //!< largest exponent

  int power = 1;

  double energy(double r2) const;                                                //!< of a pair at the distance sqrt(r2)

  //! Pair by pair. Any pointer can be null. each: sum of the energies of all pairs a particle belongs to. Returns the total energy, or 0 if neither energy nor each is wanted.
  double all_pairs(const Points& r, Points* force, std::vector<double>* each, bool energy = true);

  //! The same with the method of Barnes and Hut: a group of particles that looks smaller than theta counts as one.
  double tree(const Points& r, double theta, Points* force, std::vector<double>* each);

  //! Energy of particle i with all others if it moves from its place to another one, minus what it is now
  double change(int i, const Vec3& to) const;
  //! The same for a particle that is not there yet: its energy at a place
  double energy_at(const Vec3& at, int without = -1) const;
  //! change() and energy_at() work on these copies of the positions.
  void load(const Points& r);
  void place(int i, const Vec3& at) { m_x[i] = at.x;  m_y[i] = at.y;  m_z[i] = at.z; }

private:
  struct Node { Vec3 centre;  double size2;  int count, first, last, skip;  bool leaf; };
  void build(const Points& r);
  int split(const Points& r, int first, int last, int level);

  std::vector<double> m_x, m_y, m_z, m_fx, m_fy, m_fz, m_e;
  std::vector<Node> m_nodes;
  std::vector<std::pair<std::uint64_t, int>> m_order;                             // Morton codes and particles
};
