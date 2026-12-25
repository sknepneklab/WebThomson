/* This file is part of WebThomson. Delaunay triangulations, as in DelaunaySphere.java and DelaunayTorus.java of the Thomson
 * Applet by Cris Cecka, but written anew.
 *
 * On a sphere, the Delaunay triangulation is the convex hull. The hull is built point by point: all faces that see the new
 * point are replaced by a fan around it. The torus is unrolled onto a plane without changing angles, as in the applet. The
 * plane, with periodic copies of the points, is then rolled up to a sphere by a stereographic projection. Circles stay
 * circles in both steps, so the same code does the rest. */

#include "triangulation.hpp"

#include <algorithm>
#include <map>
#include <numeric>

namespace
{
  class Hull
  {
  public:
    struct Face { std::array<int, 3> v, next;  Vec3 normal;  double size;  int mark;  bool alive; };      // next[k]: the face across v[k], v[k + 1]

    explicit Hull(const Points& points) : p(points), m_face(points.size(), -1), m_link(points.size(), -1)
    {
      int N = static_cast<int>(p.size());
      if (N < 4) return;
      std::array<int, 4> first;
      if (!start(first)) return;
      std::vector<int> order;
      for (int i = 0; i < N; i++) if (std::find(first.begin(), first.end(), i) == first.end()) order.push_back(i);
      Random rng(12345);
      for (int i = static_cast<int>(order.size()) - 1; i > 0; i--) std::swap(order[i], order[rng.below(i + 1)]);
      m_inserted.assign(first.begin(), first.end());
      for (int i : order) insert(i, rng);
      valid = true;
    }

    const Points& p;
    std::vector<Face> faces;
    bool valid = false;

  private:
    void set(Face& f, int a, int b, int c)
    {
      f.v = {a, b, c};
      f.normal = cross(p[b] - p[a], p[c] - p[a]);
      f.size = norm(f.normal);
      f.alive = true;
      f.mark = 0;
    }

    /** Positive if the face sees the point, that is if the point is inside the circle through its corners */
    double sees(const Face& f, const Vec3& q) const { return dot(f.normal, q - p[f.v[0]]); }
    bool visible(const Face& f, const Vec3& q) const
    {
      Vec3 d = q - p[f.v[0]];
      return dot(f.normal, d) > 1e-14 * f.size * norm(d);                         // four corners of a square do not see each other
    }

    bool start(std::array<int, 4>& t)
    {
      int N = static_cast<int>(p.size());
      auto farthest = [&](auto measure) { int best = 0;  double most = -1;  for (int i = 0; i < N; i++) { double m = measure(p[i]);  if (m > most) { most = m;  best = i; } }  return best; };
      t[0] = 0;
      t[1] = farthest([&](const Vec3& q) { return norm2(q - p[t[0]]); });
      t[2] = farthest([&](const Vec3& q) { return norm2(cross(p[t[1]] - p[t[0]], q - p[t[0]])); });
      Vec3 n = cross(p[t[1]] - p[t[0]], p[t[2]] - p[t[0]]);
      t[3] = farthest([&](const Vec3& q) { return std::abs(dot(n, q - p[t[0]])); });
      double volume = dot(n, p[t[3]] - p[t[0]]);
      if (std::abs(volume) < 1e-12) return false;                                // all points on one circle
      if (volume > 0) std::swap(t[1], t[2]);
      auto [a, b, c, d] = t;
      faces.resize(4);
      set(faces[0], a, b, c);  set(faces[1], b, a, d);  set(faces[2], c, b, d);  set(faces[3], a, c, d);
      faces[0].next = {1, 2, 3};  faces[1].next = {0, 3, 2};  faces[2].next = {0, 1, 3};  faces[3].next = {0, 2, 1};
      m_face[a] = m_face[b] = m_face[c] = 0;
      m_face[d] = 1;
      return true;
    }

    int corner(const Face& f, int v) const { return f.v[0] == v ? 0 : f.v[1] == v ? 1 : 2; }

    /** Call f(face) for all faces around a vertex. */
    template <typename F> void around(int v, F f) const
    {
      int first = m_face[v], face = first;
      do
      {
        f(faces[face], face);
        face = faces[face].next[(corner(faces[face], v) + 2) % 3];
      } while (face != first);
    }

    void insert(int i, Random& rng)
    {
      const Vec3& q = p[i];
      // The closest vertex so far: start from the best of a few, then walk downhill. In a Delaunay triangulation this always arrives.
      int best = m_inserted.back(), tries = 1 + static_cast<int>(std::cbrt(static_cast<double>(m_inserted.size())));
      double least = norm2(p[best] - q);
      auto closer = [&](int v) { double d = norm2(p[v] - q);  if (d < least) { least = d;  best = v; } };
      for (int k = 0; k < tries; k++) closer(m_inserted[rng.below(static_cast<int>(m_inserted.size()))]);
      for (int from = -1; from != best;)
      {
        from = best;
        around(from, [&](const Face& f, int) { closer(f.v[(corner(f, from) + 1) % 3]); });
      }
      if (least < 1e-28) return;                                                 // two particles in one place
      // One of the faces around it sees the new point.
      int seed = -1;
      double most = -1e300;
      around(best, [&](const Face& f, int k) { double s = sees(f, q) / f.size;  if (s > most) { most = s;  seed = k; } });
      m_mark++;
      m_seen.assign(1, seed);
      faces[seed].mark = m_mark;
      m_rim.clear();
      for (std::size_t k = 0; k < m_seen.size(); k++)
        for (int e = 0; e < 3; e++)
        {
          int other = faces[m_seen[k]].next[e];
          if (faces[other].mark == m_mark) continue;
          if (visible(faces[other], q)) { faces[other].mark = m_mark;  m_seen.push_back(other); }
        }
      for (int k : m_seen)
        for (int e = 0; e < 3; e++)
          if (int other = faces[k].next[e]; faces[other].mark != m_mark) m_rim.push_back({faces[k].v[e], faces[k].v[(e + 1) % 3], other});
      for (int k : m_seen) { faces[k].alive = false;  m_free.push_back(k); }
      m_new.clear();
      for (auto [a, b, other] : m_rim)
      {
        int k;
        if (m_free.empty()) { k = static_cast<int>(faces.size());  faces.emplace_back(); }
        else { k = m_free.back();  m_free.pop_back(); }
        set(faces[k], a, b, i);
        faces[k].next[0] = other;
        for (int e = 0; e < 3; e++) if (faces[other].v[e] == b && faces[other].v[(e + 1) % 3] == a) faces[other].next[e] = k;
        m_link[a] = k;
        m_face[a] = k;
        m_new.push_back(k);
      }
      for (int k : m_new)
      {
        int after = m_link[faces[k].v[1]];                                       // the new face that starts where this one ends
        faces[k].next[1] = after;
        faces[after].next[2] = k;
      }
      m_face[i] = m_new[0];
      m_inserted.push_back(i);
    }

    std::vector<int> m_face, m_link, m_inserted, m_seen, m_free, m_new;
    std::vector<std::array<int, 3>> m_rim;
    int m_mark = 0;
  };

  struct Side { int face, edge; };                                               // edge k leads from corner k to corner k + 1
  using Across = std::vector<std::array<Side, 3>>;

  /** Neighbours and faces around each particle, in order. This walks across edges and does not compare names: when there are
   *  few particles on a torus, two of them can be neighbours twice, and one can even be its own neighbour. */
  void arrange(Triangulation& t, int N, const Across& across)
  {
    t.start.assign(N + 1, 0);
    for (auto& tri : t.triangles) for (int v : tri) t.start[v + 1]++;
    std::partial_sum(t.start.begin(), t.start.end(), t.start.begin());
    t.neighbours.resize(3 * t.triangles.size());
    t.faces.resize(3 * t.triangles.size());
    std::vector<char> done(N, 0);
    for (int f = 0; f < static_cast<int>(t.triangles.size()); f++)
      for (int c = 0; c < 3; c++)
      {
        int i = t.triangles[f][c];
        if (done[i]) continue;
        done[i] = 1;
        Side at{f, c};                                                           // the edge from i to the neighbour
        for (int k = t.start[i]; k < t.start[i + 1]; k++)
        {
          t.neighbours[k] = t.triangles[at.face][(at.edge + 1) % 3];
          t.faces[k] = at.face;
          at = across[at.face][(at.edge + 2) % 3];
        }
      }
  }

  Side opposite(const Hull& hull, int face, int edge)
  {
    int other = hull.faces[face].next[edge], a = hull.faces[face].v[edge];
    const auto& v = hull.faces[other].v;
    return {other, v[1] == a ? 0 : v[2] == a ? 1 : 2};                           // over there the edge ends where it starts here
  }

  Triangulation on_sphere(const Points& r)
  {
    Triangulation t;
    int N = static_cast<int>(r.size());
    Across across;
    if (N == 3)
    {
      Vec3 n = cross(r[1] - r[0], r[2] - r[0]);
      if (norm(n) > 1e-12)
      {
        t.triangles = {{0, 1, 2}, {0, 2, 1}};
        t.centres = {unit(n), -unit(n)};
        across = {{Side{1, 2}, Side{1, 1}, Side{1, 0}}, {Side{0, 2}, Side{0, 1}, Side{0, 0}}};
        t.complete = true;
      }
      arrange(t, N, across);
      return t;
    }
    Hull hull(r);
    if (hull.valid)
    {
      std::vector<int> number(hull.faces.size(), -1);
      for (std::size_t k = 0; k < hull.faces.size(); k++)
        if (const auto& f = hull.faces[k]; f.alive)
        {
          number[k] = static_cast<int>(t.triangles.size());
          t.triangles.push_back(f.v);
          t.centres.push_back(f.size > 0 ? f.normal * (1 / f.size) : unit(r[f.v[0]]));
        }
      for (std::size_t k = 0; k < hull.faces.size(); k++)
        if (hull.faces[k].alive)
        {
          across.emplace_back();
          for (int e = 0; e < 3; e++) { Side s = opposite(hull, static_cast<int>(k), e);  across.back()[e] = {number[s.face], s.edge}; }
        }
      t.complete = static_cast<int>(t.triangles.size()) == 2 * N - 4;
    }
    arrange(t, N, across);
    return t;
  }

  Triangulation on_torus(const Surface& surface, const Points& r)
  {
    using Name = std::array<int, 9>;
    struct Copy { int particle, a, b;  double u, v; };
    int N = static_cast<int>(r.size());
    double pu = surface.period_u(), pv = surface.period_v(), widest = std::max(pu, pv);
    std::vector<double> u(N), v(N);
    for (int i = 0; i < N; i++) surface.to_plane(r[i], u[i], v[i]);
    // Copies of the points beyond the edges of the period, as far out as it takes. At the inside of the torus the plane is stretched most.
    for (double margin = std::min(4 * surface.spacing(N) / (1 - surface.tube()), widest); margin < 10 * widest; margin *= 2)
    {
      Points sphere;
      std::vector<Copy> copies;
      int ku = static_cast<int>(std::ceil(margin / pu)), kv = static_cast<int>(std::ceil(margin / pv));
      for (int a = -ku; a <= ku; a++)
        for (int b = -kv; b <= kv; b++)
          for (int i = 0; i < N; i++)
          {
            double x = u[i] + a * pu, y = v[i] + b * pv;
            if (std::abs(x) > pu / 2 + margin || std::abs(y) > pv / 2 + margin) continue;
            double X = 2 * x / widest, Y = 2 * y / widest, d = 1 + X * X + Y * Y;
            sphere.push_back({2 * X / d, 2 * Y / d, 1 - 2 / d});
            copies.push_back({i, a, b, x, y});
          }
      Hull hull(sphere);
      if (!hull.valid) continue;

      // The same triangle appears many times. Its name, the particles and how many periods lie between them, starts with the
      // corner that makes it the smallest. The copy whose first corner has not been shifted is the one to keep.
      // The projection has turned the plane over, so corners are 0, 2, 1 here.
      auto name = [&](int k, int first)
      {
        const auto& f = hull.faces[k].v;
        const Copy* c[3];
        for (int e = 0; e < 3; e++) c[e] = &copies[f[(6 - first - e) % 3]];
        return Name{c[0]->particle, c[1]->particle, c[2]->particle, c[1]->a - c[0]->a, c[1]->b - c[0]->b, c[2]->a - c[0]->a, c[2]->b - c[0]->b, c[0]->a, c[0]->b};
      };
      auto first_corner = [&](int k)
      {
        int best = 0;
        for (int e : {1, 2}) { Name a = name(k, e), b = name(k, best);  if (std::lexicographical_compare(a.begin(), a.begin() + 7, b.begin(), b.begin() + 7)) best = e; }
        return best;
      };
      Triangulation t;
      std::vector<std::array<int, 2>> kept;                                      // face of the hull and its first corner
      std::map<std::array<int, 7>, int> number;
      auto key = [](const Name& n) { std::array<int, 7> out;  std::copy(n.begin(), n.begin() + 7, out.begin());  return out; };
      for (int k = 0; k < static_cast<int>(hull.faces.size()); k++)
      {
        if (!hull.faces[k].alive) continue;
        int first = first_corner(k);
        Name n = name(k, first);
        if (n[7] || n[8]) continue;
        const Copy* c[3];
        for (int e = 0; e < 3; e++) c[e] = &copies[hull.faces[k].v[(6 - first - e) % 3]];
        double bx = c[1]->u - c[0]->u, by = c[1]->v - c[0]->v, cx = c[2]->u - c[0]->u, cy = c[2]->v - c[0]->v;
        double d = 2 * (bx * cy - by * cx), b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
        if (!(d > 0)) continue;
        number[key(n)] = static_cast<int>(kept.size());
        kept.push_back({k, first});
        t.triangles.push_back({n[0], n[1], n[2]});
        t.centres.push_back(surface.from_plane(c[0]->u + (cy * b2 - by * c2) / d, c[0]->v + (bx * c2 - cx * b2) / d));
      }
      if (static_cast<int>(kept.size()) != 2 * N) continue;
      Across across(kept.size());
      bool good = true;
      for (std::size_t f = 0; f < kept.size() && good; f++)
        for (int e = 0; e < 3; e++)
        {
          // Edge e here leads from corner (6 - first - e) % 3 of the face of the hull to the one before, so there it is the edge that starts there.
          auto [k, first] = kept[f];
          Side s = opposite(hull, k, (5 - first - e) % 3);
          int there = first_corner(s.face);
          auto found = number.find(key(name(s.face, there)));
          if (found == number.end()) { good = false;  break; }
          across[f][e] = {found->second, (5 - there - s.edge + 3) % 3};
        }
      if (!good) continue;
      t.complete = true;
      arrange(t, N, across);
      return t;
    }
    Triangulation none;
    arrange(none, N, {});
    return none;
  }
}

Triangulation triangulate(const Surface& surface, const Points& r)
{
  if (r.size() >= 3) return surface.is_torus() ? on_torus(surface, r) : on_sphere(r);
  Triangulation t;
  t.start.assign(r.size() + 1, 0);
  return t;
}

std::vector<int> Triangulation::scars(std::vector<int>* label) const
{
  int N = size();
  std::vector<int> set(N, -1), charge(N, 0), stack, all;
  if (triangles.empty()) { if (label) *label = set;  return charge; }
  int sets = 0;
  for (int i = 0; i < N; i++)
  {
    if (degree(i) == 6 || set[i] >= 0) continue;
    int sum = 0;
    all.clear();
    stack.assign(1, i);
    set[i] = sets;
    while (!stack.empty())
    {
      int k = stack.back();
      stack.pop_back();
      all.push_back(k);
      sum += 6 - degree(k);
      for (int m = start[k]; m < start[k + 1]; m++)
        if (int j = neighbours[m]; set[j] < 0 && degree(j) != 6) { set[j] = sets;  stack.push_back(j); }
    }
    for (int k : all) charge[k] = sum;
    sets++;
  }
  if (label) *label = set;
  return charge;
}
