/* This file is part of WebThomson. What the page can do with the particles. */

#pragma once

#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <tuple>

#include "cap.hpp"
#include "methods.hpp"

class Engine
{
public:
  static constexpr int LEAST = 2, MOST = 20000;                                  //!< number of particles

  struct Status
  {
    double energy, largest, typical;                                             //!< forces along the surface, in units of the force between neighbours
    double closest, covered;                                                     //!< smallest distance, and the part of the surface that discs of this size cover
    int counts[5];                                                               //!< particles with up to 4, 5, 6, 7, and 8 or more neighbours
    int defects, scars;                                                          //!< particles without six neighbours, and connected sets of them
    int charge;                                                                  //!< sum of 6 - (number of neighbours)
    bool approximate, complete;
  };

  // The model
  void shape(bool torus, double ratio);                                          //!< particles that are there are put onto the new surface
  void power(int n);
  void sums(System::Sum how, double theta);
  void settings(const Settings& s);

  // Particles
  void random(int N, int seed);
  void spiral(int N, double twist);
  void icosahedral(int m, int n);
  void points(const Points& r);
  void add(const Vec3& at);
  void add_random();
  void remove(std::vector<int> which);
  void remove_random();
  void move(int i, const Vec3& to);
  void add_midpoints();
  void add_centres();
  void turn(const std::vector<int>& which, double angle, const std::vector<int>& around);         //!< around the middle of some particles
  Cap cap(int i) { return cap_around(triangulation(), i); }
  void again() { touched(); }                                                    //!< let the method start once more

  //! Returns how many steps have been made. Fewer than n if the method has finished or something has gone wrong.
  int run(int n);
  bool finished() const { return m_method && m_method->finished(); }
  std::string message() const { return m_message.empty() && m_method ? m_method->message() : m_message; }

  // The lowest energy of each system since the page was opened
  bool has_lowest() const { return m_lowest.count(key()) > 0; }
  double lowest() const;
  void show_lowest();

  // What there is to see. trial: what a search is working on, not what it has found
  int size() const { return m_s.size(); }
  double steps() const { return m_steps; }
  const System& system() const { return m_s; }
  const Points& shown() const;
  const Triangulation& triangulation();
  Status status();
  Method::Report report() const;
  const std::vector<double>* trace(int k) const { return m_method ? m_method->trace(k) : nullptr; }
  //! One value per particle: neighbours, energy, strain, force, scar, distance
  std::vector<double> values(const std::string& name);

private:
  using Key = std::tuple<bool, double, int, int>;
  Key key() const { return {m_s.surface.is_torus(), m_s.surface.tube(), m_s.pot.power, m_s.size()}; }
  void replace(Points r);
  void adopt() { if (&shown() != &m_s.r) m_s.r = Points(shown()); }              //!< the user changes what is on the screen
  void touched();                                                                //!< somebody other than the method has changed the particles
  void changed() { m_fresh = false;  m_triangulated = false; }
  void measure();
  static void check(std::size_t N);

  System m_s;
  Settings m_settings;
  std::unique_ptr<Method> m_method;
  std::map<Key, std::pair<double, Points>> m_lowest;
  std::string m_message;
  double m_steps = 0;

  bool m_fresh = false, m_triangulated = false;
  double m_energy = 0;
  Points m_force;
  std::vector<double> m_each;
  Triangulation m_triangulation;
};
