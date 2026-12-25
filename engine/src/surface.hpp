/* This file is part of WebThomson. The sphere and the torus, after Sphere.java and Torus.java of the Thomson Applet by Cris Cecka. */

#pragma once

#include "random.hpp"
#include "vec3.hpp"

/** A sphere of radius 1, or a torus around the z axis whose centre line has the radius R = 1 and whose tube has the radius r. */
class Surface
{
public:
  static Surface sphere() { return Surface(false, 0); }
  static Surface torus(double ratio) { return Surface(true, 1 / ratio); }        //!< ratio: R / r

  bool is_torus() const { return m_torus; }
  double tube() const { return m_r; }
  double extent() const { return m_torus ? 1 + m_r : 1; }                        //!< largest distance from the origin
  double area() const { return m_torus ? 4 * M_PI * M_PI * m_r : 4 * M_PI; }
  int euler() const { return m_torus ? 0 : 2; }                                  //!< vertices - edges + faces of any triangulation
  int faces(int N) const { return 2 * (N - euler()); }

  //! Distance between neighbours in a perfect triangular lattice that covers the surface with N particles
  double spacing(int N) const { return std::sqrt(2 * area() / (std::sqrt(3.0) * N)); }

  Vec3 normal(const Vec3& p) const;                                              //!< outward unit vector, for p on the surface
  Vec3 project(const Vec3& p) const;                                             //!< the closest point of the surface
  Vec3 tangent(const Vec3& v, const Vec3& p) const { Vec3 n = normal(p);  return v - n * dot(v, n); }
  Vec3 random(Random& rng) const;                                                //!< uniform on the surface
  Points spiral(int N, double twist) const;

  //! The torus unrolled onto a plane without changing angles, so that small circles stay circles. Both coordinates are periodic.
  void to_plane(const Vec3& p, double& u, double& v) const;
  Vec3 from_plane(double u, double v) const;
  double period_u() const { return 2 * M_PI; }
  double period_v() const { return M_PI * m_prefactor; }

private:
  Surface(bool torus, double r);
  Vec3 at(double theta, double alpha) const;

  bool m_torus;
  double m_r, m_prefactor = 0, m_infactor = 0;
};
