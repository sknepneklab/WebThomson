/* This file is part of WebThomson. The algorithms. Most of them come from the Thomson Applet by Cris Cecka and co-workers;
 * FIRE and basin hopping are new. */

#pragma once

#include <memory>
#include <string>
#include <utility>
#include <vector>

#include "system.hpp"

//! Everything the user can set. Lengths are in units of the distance between neighbours, temperatures in units of their energy.
struct Settings
{
  std::string method = "fire";
  double tolerance = 1e-10;        //!< a minimum is found when the largest force is smaller than this times the force between neighbours
  double step = 1;                 //!< of the relaxation methods, in the units of the applet
  bool automatic = true;           //!< let the method choose its step
  double temperature = 0.01;
  double movement = 0.1;
  int degree = 2;                  //!< local relaxation: how many steps along the triangulation the forces reach
  double growth = 0.05;            //!< hard discs: how likely they grow after a sweep
  std::string moves = "mixed";     //!< basin hopping: shake, jump, twist or mixed
  double shake = 0.4;              //!< basin hopping: largest displacement
  int colony = 6, generations = 20;
  bool watch = false;              //!< show what the search is trying instead of what it has found
};

class Method
{
public:
  using Report = std::vector<std::pair<std::string, double>>;

  explicit Method(const Settings& s) : set(s) {}
  virtual ~Method() = default;
  virtual void change(const Settings& s) { set = s; }                            //!< new settings for the same method
  virtual void restart(System&) {}                                               //!< somebody has changed the particles
  virtual void step(System&) = 0;
  virtual bool finished() const { return false; }
  virtual std::string message() const { return ""; }
  virtual void report(Report&) const {}
  virtual const Points* trial() const { return nullptr; }                        //!< what a search is working on
  virtual const Triangulation* connections() const { return nullptr; }           //!< if the method keeps its own
  //! Of a search, one entry per attempt: energies of what was tried, of what it goes on from, and the lowest so far
  virtual const std::vector<double>* trace(int) const { return nullptr; }

protected:
  Settings set;
};

std::unique_ptr<Method> make_method(const Settings& settings);

/** The FIRE minimiser on a curved surface. Also used by the searches. */
class Fire
{
public:
  void reset() { m_v.clear(); }
  void step(System& s, Points& r);
  double largest() const { return m_largest; }                                   //!< force along the surface in units of the force between neighbours, before the last step
  double timestep() const { return m_dt; }

private:
  Points m_v, m_f;
  double m_dt = 0, m_alpha = 0, m_largest = 1e300;
  int m_downhill = 0;
};
