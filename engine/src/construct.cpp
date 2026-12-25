/* This file is part of WebThomson. After SphereIco.java of the Thomson Applet by Cris Cecka, with whole numbers instead of
 * tests against small distances to decide which points belong to a face. */

#include "construct.hpp"

#include <algorithm>
#include <array>

Points icosahedral(int m, int n)
{
  const double g = (1 + std::sqrt(5.0)) / 2;
  Points corners;
  for (int a : {-1, 1}) for (int b : {-1, 1}) { corners.push_back({0, 1.0 * a, b * g});  corners.push_back({1.0 * a, b * g, 0});  corners.push_back({b * g, 0, 1.0 * a}); }
  // One corner at the top
  Vec3 top = unit(corners[0]), axis = unit(cross(top, {0, 0, 1}));
  for (Vec3& c : corners) c = turned(unit(c), axis, std::acos(top.z));

  int T = m * m + m * n + n * n;
  Points out = corners, edges;
  if (T == 0) return {{0, 0, 1}, {0, 0, -1}};
  for (int a = 0; a < 12; a++)
    for (int b = a + 1; b < 12; b++)
      for (int c = b + 1; c < 12; c++)
      {
        auto near = [&](int i, int j) { return norm2(corners[i] - corners[j]) < 1.2; };                 // the edge is 1.05 long
        if (!near(a, b) || !near(b, c) || !near(a, c)) continue;
        Vec3 A = corners[a], B = corners[b], C = corners[c];
        if (dot(cross(B - A, C - A), A) < 0) std::swap(B, C);
        // The point (i, j) of the lattice has the weights w, u and v at the corners (0, 0), (m, n) and (-n, m + n), times T.
        for (int i = -n; i <= m; i++)
          for (int j = 0; j <= m + n; j++)
          {
            int u = i * (m + n) + j * n, v = j * m - i * n, w = T - u - v;
            if (u < 0 || v < 0 || w < 0 || u == T || v == T || w == T) continue;
            Vec3 p = unit(A * w + B * u + C * v);
            if (u > 0 && v > 0 && w > 0) { out.push_back(p);  continue; }
            // Points on an edge belong to two faces.
            if (std::none_of(edges.begin(), edges.end(), [&](const Vec3& q) { return norm2(p - q) < 1e-12; })) edges.push_back(p);
          }
      }
  out.insert(out.end(), edges.begin(), edges.end());
  return out;
}
