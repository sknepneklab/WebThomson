/* This file is part of WebThomson. After Potential.java (Cris Cecka) and Octree.java (Jimmy Zhu) of the Thomson Applet.
 *
 * Two things differ from there. Forces are true gradients: the applet leaves out the factor n, which only changes the
 * unit of time. And the force for n = 12 really belongs to 1/r^12; in the applet it is that of 1/r^11. */

#include "interaction.hpp"

#include <algorithm>
#include <cmath>

namespace
{
  template <int n> inline double whole(double x)                                 // x^n
  {
    if constexpr (n == 0) return 1;
    else if constexpr (n % 2) return x * whole<n / 2>(x * x);
    else return whole<n / 2>(x * x);
  }

  /** r^-n from r^-2 */
  template <int n> inline double inverse(double inv2)
  {
    if constexpr (n % 2) return whole<n / 2>(inv2) * std::sqrt(inv2);
    else return whole<n / 2>(inv2);
  }

  template <int n> inline double pair_energy(double r2)
  {
    if constexpr (n == 0) return -0.5 * std::log(r2);
    else return inverse<n>(1 / r2);
  }

  template <int n, bool FORCE, bool ENERGY>
  double pairs(int N, const double* __restrict x, const double* __restrict y, const double* __restrict z,
               double* __restrict fx, double* __restrict fy, double* __restrict fz, double* __restrict e)
  {
    constexpr double factor = n == 0 ? 1 : n;
    double total = 0;
    for (int i = 0; i < N; i++)
    {
      const double xi = x[i], yi = y[i], zi = z[i];
      double sx = 0, sy = 0, sz = 0, sum = 0;
      for (int j = i + 1; j < N; j++)
      {
        double dx = xi - x[j], dy = yi - y[j], dz = zi - z[j], r2 = dx * dx + dy * dy + dz * dz;
        double inv2 = 1 / r2, p = inverse<n>(inv2);
        if constexpr (FORCE)
        {
          double f = factor * p * inv2;
          dx *= f;  dy *= f;  dz *= f;
          sx += dx;  sy += dy;  sz += dz;
          fx[j] -= dx;  fy[j] -= dy;  fz[j] -= dz;
        }
        if constexpr (ENERGY)
        {
          double v = n == 0 ? pair_energy<0>(r2) : p;
          sum += v;
          e[j] += v;
        }
      }
      if constexpr (FORCE) { fx[i] += sx;  fy[i] += sy;  fz[i] += sz; }
      if constexpr (ENERGY) { e[i] += sum;  total += sum; }
    }
    return total;
  }

  template <int n> double difference(int first, int last, const double* __restrict x, const double* __restrict y, const double* __restrict z, const Vec3& to, const Vec3& from)
  {
    double sum = 0;
    if constexpr (n == 0)
    {
      // The logarithm of a product, taken now and then, is much cheaper than a sum of logarithms.
      double product = 1;
      for (int j = first; j < last; j++)
      {
        double ax = to.x - x[j], ay = to.y - y[j], az = to.z - z[j], bx = from.x - x[j], by = from.y - y[j], bz = from.z - z[j];
        product *= (bx * bx + by * by + bz * bz) / (ax * ax + ay * ay + az * az);
        if ((j & 7) == 7) { sum += std::log(product);  product = 1; }
      }
      return 0.5 * (sum + std::log(product));
    }
    else
    {
      for (int j = first; j < last; j++)
      {
        double ax = to.x - x[j], ay = to.y - y[j], az = to.z - z[j], bx = from.x - x[j], by = from.y - y[j], bz = from.z - z[j];
        sum += inverse<n>(1 / (ax * ax + ay * ay + az * az)) - inverse<n>(1 / (bx * bx + by * by + bz * bz));
      }
      return sum;
    }
  }

  template <int n> double at_place(int first, int last, const double* __restrict x, const double* __restrict y, const double* __restrict z, const Vec3& at)
  {
    double sum = 0;
    for (int j = first; j < last; j++)
    {
      double dx = at.x - x[j], dy = at.y - y[j], dz = at.z - z[j];
      sum += pair_energy<n>(dx * dx + dy * dy + dz * dz);
    }
    return sum;
  }

  /** Call f with the exponent as a constant that the compiler can work with. */
  template <typename F> auto with(int power, F f)
  {
    switch (power)
    {
#define CASE(n) case n: return f(std::integral_constant<int, n>())
      CASE(0);  CASE(2);  CASE(3);  CASE(4);  CASE(5);  CASE(6);  CASE(7);  CASE(8);  CASE(9);  CASE(10);  CASE(11);  CASE(12);
#undef CASE
      default: return f(std::integral_constant<int, 1>());
    }
  }

  std::uint64_t spread(std::uint64_t x)                                          // two empty bits between any two of 21 bits
  {
    x = (x | x << 32) & 0x1f00000000ffffull;
    x = (x | x << 16) & 0x1f0000ff0000ffull;
    x = (x | x << 8) & 0x100f00f00f00f00full;
    x = (x | x << 4) & 0x10c30c30c30c30c3ull;
    return (x | x << 2) & 0x1249249249249249ull;
  }
  constexpr int LEVELS = 21, LEAF = 8;
}

double Interaction::energy(double r2) const { return with(power, [&](auto n) { return pair_energy<n>(r2); }); }

void Interaction::load(const Points& r)
{
  m_x.resize(r.size());  m_y.resize(r.size());  m_z.resize(r.size());
  for (std::size_t i = 0; i < r.size(); i++) place(static_cast<int>(i), r[i]);
}

double Interaction::all_pairs(const Points& r, Points* force, std::vector<double>* each, bool energy)
{
  int N = static_cast<int>(r.size());
  bool energies = energy || each;
  load(r);
  if (force) { m_fx.assign(N, 0);  m_fy.assign(N, 0);  m_fz.assign(N, 0); }
  if (energies) m_e.assign(N, 0);
  double total = with(power, [&](auto n)
  {
    auto go = [&](auto F, auto E) { return pairs<n, F.value, E.value>(N, m_x.data(), m_y.data(), m_z.data(), m_fx.data(), m_fy.data(), m_fz.data(), m_e.data()); };
    std::true_type yes;
    std::false_type no;
    return force ? (energies ? go(yes, yes) : go(yes, no)) : go(no, yes);
  });
  if (force)
  {
    force->resize(N);
    for (int i = 0; i < N; i++) (*force)[i] = {m_fx[i], m_fy[i], m_fz[i]};
  }
  if (each) *each = m_e;
  return total;
}

double Interaction::change(int i, const Vec3& to) const
{
  Vec3 from{m_x[i], m_y[i], m_z[i]};
  const double *x = m_x.data(), *y = m_y.data(), *z = m_z.data();
  int N = static_cast<int>(m_x.size());
  return with(power, [&](auto n) { return difference<n>(0, i, x, y, z, to, from) + difference<n>(i + 1, N, x, y, z, to, from); });
}

double Interaction::energy_at(const Vec3& at, int without) const
{
  const double *x = m_x.data(), *y = m_y.data(), *z = m_z.data();
  int N = static_cast<int>(m_x.size()), i = without < 0 ? N : without;
  return with(power, [&](auto n) { return at_place<n>(0, i, x, y, z, at) + (i < N ? at_place<n>(i + 1, N, x, y, z, at) : 0.0); });
}

// ------------------------------------------------------------------ Barnes and Hut

/** Nodes are stored in the order in which a walk through the tree meets them. skip: where to go on if a node is not opened. */
int Interaction::split(const Points& r, int first, int last, int level)
{
  int self = static_cast<int>(m_nodes.size());
  m_nodes.push_back({});
  Vec3 sum, low = r[m_order[first].second], high = low;
  for (int k = first; k < last; k++)
  {
    const Vec3& p = r[m_order[k].second];
    sum += p;
    low = {std::min(low.x, p.x), std::min(low.y, p.y), std::min(low.z, p.z)};
    high = {std::max(high.x, p.x), std::max(high.y, p.y), std::max(high.z, p.z)};
  }
  Vec3 d = high - low;
  double size = std::max({d.x, d.y, d.z});
  bool leaf = last - first <= LEAF || level < 0;
  if (!leaf)
    for (int from = first; from < last;)
    {
      std::uint64_t part = m_order[from].first >> (3 * level);
      int to = from + 1;
      while (to < last && m_order[to].first >> (3 * level) == part) to++;
      split(r, from, to, level - 1);
      from = to;
    }
  m_nodes[self] = {sum * (1.0 / (last - first)), size * size, last - first, first, last, static_cast<int>(m_nodes.size()), leaf};
  return self;
}

void Interaction::build(const Points& r)
{
  double most = 0;
  for (const Vec3& p : r) most = std::max({most, std::abs(p.x), std::abs(p.y), std::abs(p.z)});
  double scale = ((1 << LEVELS) - 1) / (2 * most + 1e-300);
  auto cell = [&](double x) { return spread(static_cast<std::uint64_t>((x + most) * scale)); };
  m_order.resize(r.size());
  for (std::size_t i = 0; i < r.size(); i++) m_order[i] = {cell(r[i].x) | cell(r[i].y) << 1 | cell(r[i].z) << 2, static_cast<int>(i)};
  std::sort(m_order.begin(), m_order.end());
  m_nodes.clear();
  split(r, 0, static_cast<int>(r.size()), LEVELS - 1);
}

double Interaction::tree(const Points& r, double theta, Points* force, std::vector<double>* each)
{
  int N = static_cast<int>(r.size()), nodes;
  build(r);
  nodes = static_cast<int>(m_nodes.size());
  if (force) force->assign(N, {});
  if (each) each->assign(N, 0);
  double limit = 1 / (theta * theta);
  return with(power, [&](auto n)
  {
    constexpr double factor = n == 0 ? 1 : static_cast<double>(n.value);
    double total = 0;
    for (int m = 0; m < N; m++)
    {
      int i = m_order[m].second;
      Vec3 at = r[i], f;
      double e = 0;
      auto add = [&](const Vec3& from, double many)
      {
        Vec3 d = at - from;
        double r2 = norm2(d), inv2 = 1 / r2, p = inverse<n>(inv2);
        f += d * (many * factor * p * inv2);
        e += many * (n == 0 ? pair_energy<0>(r2) : p);
      };
      for (int k = 0; k < nodes;)
      {
        const Node& node = m_nodes[k];
        if (!node.leaf && node.size2 * limit >= norm2(at - node.centre)) { k++;  continue; }
        if (node.leaf && node.size2 * limit >= norm2(at - node.centre))
        {
          for (int q = node.first; q < node.last; q++) if (q != m) add(r[m_order[q].second], 1);
        }
        else add(node.centre, node.count);
        k = node.skip;
      }
      if (force) (*force)[i] = f;
      if (each) (*each)[i] = e;
      total += e;
    }
    return total / 2;
  });
}
