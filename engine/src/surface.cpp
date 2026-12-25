/* This file is part of WebThomson. After Sphere.java and Torus.java of the Thomson Applet by Cris Cecka. */

#include "surface.hpp"

#include <algorithm>

Surface::Surface(bool torus, double r) : m_torus(torus), m_r(r)
{
  if (!torus) return;
  double minus = std::sqrt(1 - r), plus = std::sqrt(1 + r);
  m_prefactor = 2 * r / (minus * plus);
  m_infactor = minus / plus;
}

Vec3 Surface::at(double theta, double alpha) const
{
  double R = 1 + m_r * std::cos(alpha);
  return {R * std::cos(theta), R * std::sin(theta), m_r * std::sin(alpha)};
}

Vec3 Surface::normal(const Vec3& p) const
{
  if (!m_torus) return unit(p);
  double rho = std::sqrt(p.x * p.x + p.y * p.y), s = 1 - 1 / rho;
  return unit({p.x * s, p.y * s, p.z});
}

Vec3 Surface::project(const Vec3& p) const
{
  if (!m_torus)
  {
    double l = norm(p);
    return l > 0 ? p * (1 / l) : Vec3{0, 0, 1};
  }
  double rho = std::sqrt(p.x * p.x + p.y * p.y);
  if (rho < 1e-300) return {1 - m_r, 0, 0};
  double out = rho - 1, l = std::sqrt(out * out + p.z * p.z);
  if (l < 1e-300) return {p.x / rho * (1 + m_r), p.y / rho * (1 + m_r), 0};
  double R = (1 + m_r * out / l) / rho;
  return {p.x * R, p.y * R, m_r * p.z / l};
}

Vec3 Surface::random(Random& rng) const
{
  if (!m_torus) return rng.direction();
  double alpha, u;
  do { alpha = 2 * M_PI * rng.uniform();  u = (1 + m_r) * rng.uniform(); } while (u > 1 + m_r * std::cos(alpha));
  return at(2 * M_PI * rng.uniform(), alpha);
}

/** The spirals of the Thomson Applet. On the sphere, twist = 1 is close to the generalised spiral of Saff and Kuijlaars. */
Points Surface::spiral(int N, double twist) const
{
  Points out(N);
  if (m_torus)
  {
    for (int i = 0; i < N; i++) out[i] = at(2 * M_PI * i / N, 10 * twist * i / std::sqrt(static_cast<double>(N)));
    return out;
  }
  out[0] = {0, 0, 1};
  if (N > 1) out[1] = {0, 0, -1};
  double phi = 0, z = -1, dz = 2.0 / (N - 1), dphi = twist * 3.806 / std::sqrt(static_cast<double>(N));
  for (int i = 2; i < N; i++)
  {
    z += dz;
    double s = std::sqrt(std::max(0.0, 1 - z * z));
    phi += dphi / s;
    out[i] = {std::cos(phi) * s, std::sin(phi) * s, z};
  }
  return out;
}

void Surface::to_plane(const Vec3& p, double& u, double& v) const
{
  double alpha = std::atan2(p.z, std::sqrt(p.x * p.x + p.y * p.y) - 1);
  u = std::atan2(p.y, p.x);
  v = m_prefactor * std::atan(std::tan(alpha / 2) * m_infactor);
}

Vec3 Surface::from_plane(double u, double v) const
{
  // Bring v into its period before taking the tangent, whose poles are at its ends.
  double period = period_v();
  v -= period * std::round(v / period);
  return at(u, 2 * std::atan(std::tan(v / m_prefactor) / m_infactor));
}
