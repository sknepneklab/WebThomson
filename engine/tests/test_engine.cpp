/* This file is part of WebThomson. Tests of the engine against what is known exactly or has been published. */

#include <chrono>
#include <cstdio>
#include <cstring>
#include <functional>
#include <set>

#include "construct.hpp"
#include "engine.hpp"

static int failures = 0;
static void check(bool good, const char* what, double got = NAN, double wanted = NAN)
{
  if (good) return;
  failures++;
  std::printf("  FAILED: %s", what);
  if (!std::isnan(got)) std::printf(" (%.12g, should be %.12g)", got, wanted);
  std::puts("");
}
static void close_to(double got, double wanted, double tolerance, const char* what) { check(std::abs(got - wanted) <= tolerance, what, got, wanted); }

static Settings method(const std::string& name) { Settings s;  s.method = name;  return s; }
static void finish(Engine& e, double most = 100000) { while (!e.finished() && e.steps() < most) if (e.run(100) == 0 && !e.finished()) break; }
static Engine relaxed(int N, int seed, int power = 1, bool torus = false, double ratio = 1.5)
{
  Engine e;
  e.shape(torus, ratio);
  e.power(power);
  e.random(N, seed);
  e.settings(method("fire"));
  finish(e);
  return e;
}
static Points scattered(const Surface& s, int N, int seed) { Random rng(seed);  Points r(N);  for (Vec3& p : r) p = s.random(rng);  return r; }

static void surfaces()
{
  Random rng(1);
  for (const Surface& s : {Surface::sphere(), Surface::torus(1.2), Surface::torus(1.414), Surface::torus(5)})
  {
    double off = 0, turned = 0, back = 0, angles = 0;
    for (int k = 0; k < 200; k++)
    {
      Vec3 p = s.random(rng), q = s.project(p + rng.direction() * 0.05);
      off = std::max(off, norm(s.project(q) - q));
      turned = std::max(turned, norm(cross(unit(s.project(p * 1.0 + s.normal(p) * 0.01) - p), s.normal(p)) * 0.01));
      if (!s.is_torus()) continue;
      double u, v;
      s.to_plane(p, u, v);
      back = std::max(back, norm(s.from_plane(u + 3 * s.period_u(), v - 2 * s.period_v()) - p));
      // Conformal: steps along u and v have the same length and are at right angles.
      double h = 1e-5;
      Vec3 du = (s.from_plane(u + h, v) - s.from_plane(u - h, v)) * (0.5 / h), dv = (s.from_plane(u, v + h) - s.from_plane(u, v - h)) * (0.5 / h);
      angles = std::max({angles, std::abs(dot(du, dv)) / norm2(du), std::abs(norm(du) / norm(dv) - 1)});
    }
    check(off < 1e-12, "projected points stay where they are", off, 0);
    check(back < 1e-9, "torus to plane and back", back, 0);
    check(angles < 1e-5, "the map of the torus keeps angles", angles, 0);
  }
  // Points of the torus are uniform: half of the area is where rho > 1 + 2 r / pi ... count the outer half instead, which has the share 1/2 + r / (pi R)
  Surface t = Surface::torus(2);
  int out = 0, many = 200000;
  for (int k = 0; k < many; k++) { Vec3 p = t.random(rng);  out += p.x * p.x + p.y * p.y > 1; }
  close_to(out / static_cast<double>(many), 0.5 + 0.5 / M_PI, 0.005, "random points are uniform on the torus");
}

static void interactions()
{
  for (int n = 0; n <= Interaction::most; n++)
    for (const Surface& s : {Surface::sphere(), Surface::torus(1.5)})
    {
      Interaction pot;
      pot.power = n;
      Points r = scattered(s, 30, 5), f, g;
      std::vector<double> each, approximate;
      double E = pot.all_pairs(r, &f, &each), sum = 0;
      for (std::size_t i = 0; i < r.size(); i++) for (std::size_t j = 0; j < i; j++) sum += n ? std::pow(norm(r[i] - r[j]), -n) : -std::log(norm(r[i] - r[j]));
      close_to(E / sum, 1, 1e-12, "energy");
      double half = 0;
      for (double e : each) half += e / 2;
      close_to(half / E, 1, 1e-12, "energies of the particles add up to twice the total");
      double wrong = 0, largest = 0;
      for (int i = 0; i < 30; i++)
        for (int d = 0; d < 3; d++)
        {
          Points a = r, b = r;
          double h = 1e-6, *pa = d == 0 ? &a[i].x : d == 1 ? &a[i].y : &a[i].z, *pb = d == 0 ? &b[i].x : d == 1 ? &b[i].y : &b[i].z;
          *pa += h;  *pb -= h;
          pot.load(r);
          double slope = (pot.change(i, b[i]) - pot.change(i, a[i])) / (2 * h), force = d == 0 ? f[i].x : d == 1 ? f[i].y : f[i].z;
          wrong = std::max(wrong, std::abs(slope - force));
          largest = std::max(largest, std::abs(force));
        }
      check(wrong < 1e-6 * largest, "the force is minus the gradient of the energy", wrong / largest, 0);
      Points one = r;
      one[7] = s.random(*std::make_unique<Random>(3));
      pot.load(r);
      double d = pot.change(7, one[7]);
      close_to(d, pot.energy_at(one[7], 7) - pot.energy_at(r[7], 7), 1e-9 * std::abs(E), "energy at a place");
      close_to(d, pot.all_pairs(one, nullptr, nullptr) - E, 1e-9 * std::abs(E), "energy of a move");
    }
  // The tree becomes exact as theta goes to zero.
  Interaction pot;
  Points r = scattered(Surface::sphere(), 3000, 2), exact, f;
  double E = pot.all_pairs(r, &exact, nullptr), before = 1;
  for (double theta : {0.8, 0.4, 0.2})
  {
    double e = pot.tree(r, theta, &f, nullptr), off = 0, all = 0;
    for (std::size_t i = 0; i < r.size(); i++) { off += norm2(f[i] - exact[i]);  all += norm2(exact[i]); }
    off = std::sqrt(off / all);
    check(off < before && std::abs(e / E - 1) < 0.01, "forces of the tree", off, before);
    before = off;
  }
  check(before < 2e-4, "accuracy of the tree", before, 0);
}

static void triangulations()
{
  for (bool torus : {false, true})
    for (double ratio : torus ? std::vector<double>{1.1, 1.414, 4} : std::vector<double>{0})
      for (int N : {4, 5, 8, 12, 50, 300})
        for (int seed = 0; seed < 4; seed++)
        {
          Surface s = torus ? Surface::torus(ratio) : Surface::sphere();
          Points r = scattered(s, N, seed);
          Triangulation t = triangulate(s, r);
          check(t.complete, "a complete triangulation");
          if (!t.complete) continue;
          int charge = 0;
          for (int i = 0; i < N; i++)
          {
            charge += 6 - t.degree(i);
            for (int k = t.start[i]; k < t.start[i + 1]; k++)
            {
              // The triangle between this neighbour and the next has exactly these three corners.
              std::multiset<int> a(t.triangles[t.faces[k]].begin(), t.triangles[t.faces[k]].end()), b{i, t.neighbours[k], t.neighbours[k + 1 < t.start[i + 1] ? k + 1 : t.start[i]]};
              if (a != b) { check(false, "neighbours in order");  k = t.start[i + 1];  i = N; }
            }
          }
          check(charge == 6 * s.euler(), "total charge", charge, 6 * s.euler());
          // No particle is inside the circle through the corners of a triangle.
          int inside = 0;
          for (std::size_t k = 0; k < t.triangles.size(); k++)
          {
            const auto& f = t.triangles[k];
            if (!torus)
            {
              double c = dot(t.centres[k], r[f[0]]);
              for (int i = 0; i < N; i++) if (i != f[0] && i != f[1] && i != f[2] && dot(t.centres[k], r[i]) > c + 1e-12) inside++;
              continue;
            }
            double u, v, x, y;
            s.to_plane(t.centres[k], u, v);
            auto far = [&](int i)
            {
              s.to_plane(r[i], x, y);
              x -= u;  y -= v;
              x -= s.period_u() * std::round(x / s.period_u());
              y -= s.period_v() * std::round(y / s.period_v());
              return x * x + y * y;
            };
            double c = far(f[0]);
            for (int i = 0; i < N; i++) if (i != f[0] && i != f[1] && i != f[2] && far(i) < c * (1 - 1e-9)) inside++;
          }
          check(inside == 0, "circles are empty", inside, 0);
        }
  // Many points on one circle, and squares: the eight corners of a cube, and a grid
  Points cube;
  for (int a : {-1, 1}) for (int b : {-1, 1}) for (int c : {-1, 1}) cube.push_back(unit({1.0 * a, 1.0 * b, 1.0 * c}));
  check(triangulate(Surface::sphere(), cube).triangles.size() == 12, "a cube");
  Points globe{{0, 0, 1}, {0, 0, -1}};
  for (int a = 1; a < 12; a++) for (int b = 0; b < 24; b++) globe.push_back({std::sin(a * M_PI / 12) * std::cos(b * M_PI / 12), std::sin(a * M_PI / 12) * std::sin(b * M_PI / 12), std::cos(a * M_PI / 12)});
  check(triangulate(Surface::sphere(), globe).complete, "circles of latitude");
  check(triangulate(Surface::torus(1.5), Surface::torus(1.5).spiral(400, 1)).complete, "a spiral on the torus");
  check(triangulate(Surface::sphere(), Surface::sphere().spiral(20000, 1)).complete, "20000 points of a spiral");
}

static void constructions()
{
  for (auto [m, n] : std::vector<std::pair<int, int>>{{1, 0}, {1, 1}, {2, 0}, {2, 1}, {1, 2}, {3, 0}, {3, 1}, {5, 2}, {0, 4}, {6, 6}, {10, 0}})
  {
    Engine e;
    e.icosahedral(m, n);
    Engine::Status s = e.status();
    check(e.size() == 10 * (m * m + m * n + n * n) + 2, "number of points", e.size(), 10 * (m * m + m * n + n * n) + 2);
    check(s.counts[1] == 12 && s.defects == 12 && s.complete, "twelve particles with five neighbours", s.counts[1], 12);
    const Triangulation& t = e.triangulation();
    for (int i = 0; i < 12; i++) check(t.degree(i) == 5, "they are at the corners");
  }
  // (2, 1) and (1, 2) are mirror images: walking 2 steps, turning left by 60 degrees and walking 1 step leads from corner to corner.
  auto arrives = [](int m, int n, int first, int second)
  {
    Engine e;
    e.icosahedral(m, n);
    const Triangulation& t = e.triangulation();
    int before = 0, at = t.neighbours[t.start[0]];
    auto turn = [&](int steps)
    {
      int z = t.degree(at), k = 0;
      while (t.neighbours[t.start[at] + k] != before) k++;
      before = at;
      at = t.neighbours[t.start[at] + (k + steps) % z];
    };
    for (int k = 1; k < first; k++) turn(3);
    turn(4);
    for (int k = 1; k < second; k++) turn(3);
    return t.degree(at) == 5;
  };
  check(arrives(2, 1, 2, 1) != arrives(1, 2, 2, 1), "(2, 1) and (1, 2) are mirror images");
  // The first thing to try in the applet: 12 particles, and particles in the middle of all triangles, twice
  Engine e = relaxed(12, 1);
  e.add_centres();
  check(e.size() == 32, "12 + 20 particles", e.size(), 32);
  finish(e);
  close_to(e.status().energy, 412.261274651, 1e-8, "32 particles");
  e.add_centres();
  finish(e);
  check(e.size() == 92 && e.status().counts[1] == 12, "32 + 60 particles", e.size(), 92);
  check(e.status().energy > 3745.291636 + 1e-3, "this is not the ground state for 92 particles", e.status().energy, 3745.291636);
  e.add_midpoints();
  check(e.size() == 92 + 270, "midpoints", e.size(), 362);
}

static void minima()
{
  // D. J. Wales and S. Ulker, Phys. Rev. B 74, 212101 (2006), and the table of the Cambridge Cluster Database
  const std::pair<int, double> known[] = {{2, 0.5}, {3, 1.732050808}, {4, 3.674234614}, {5, 6.474691495}, {6, 9.985281374}, {7, 14.452977414}, {8, 19.675287861},
    {9, 25.759986531}, {10, 32.716949460}, {11, 40.596450510}, {12, 49.165253058}, {20, 150.881568334}, {32, 412.261274651}, {72, 2255.001190975}};
  for (auto [N, E] : known)
    for (const char* name : {"fire", "relax"})
    {
      double least = 1e300;
      for (int seed = 1; seed <= 4; seed++)
      {
        Engine e;
        e.random(N, seed);
        e.settings(method(name));
        finish(e);
        check(e.finished(), "it comes to an end");
        least = std::min(least, e.status().energy);
      }
      close_to(least, E, std::strcmp(name, "fire") ? 2e-6 * E : 2e-9 * E + 6e-10, name);
    }
  // At a minimum, no direction leads down.
  for (int n : {0, 1, 6, 12})
    for (bool torus : {false, true})
    {
      Engine e = relaxed(60, 2, n, torus);
      Engine::Status s = e.status();
      check(e.finished() && s.largest < 1e-9, "FIRE arrives", s.largest, 0);
      Interaction pot = e.system().pot;
      Random rng(8);
      double least = 1e300;
      for (int k = 0; k < 50; k++)
      {
        Points r = e.system().r;
        for (Vec3& p : r) p = e.system().surface.project(p + rng.direction() * (1e-3 * e.system().spacing()));
        least = std::min(least, pot.all_pairs(r, nullptr, nullptr) - s.energy);
      }
      check(least > 0, "and it is a minimum", least, 0);
    }
}

static void searches()
{
  for (const char* name : {"basin", "genetic"})
    for (auto [N, E] : std::vector<std::pair<int, double>>{{38, 593.038503566}, {60, 1543.830400976}, {100, 4448.350634331}})
    {
      Engine e;
      e.random(N, 4);
      Settings s = method(name);
      e.settings(s);
      while (!e.finished() && e.steps() < 400000 && !(e.has_lowest() && e.lowest() < E + 1e-7)) { e.run(200);  e.status(); }
      close_to(e.status().energy, E, 2e-6, name);
      check(e.trace(0) && e.trace(1) && e.trace(2)->size() == e.trace(0)->size(), "the record of a search");
      for (std::size_t k = 1; k < e.trace(2)->size(); k++) if ((*e.trace(2))[k] > (*e.trace(2))[k - 1]) { check(false, "the lowest energy never goes up");  break; }
    }
  Engine e;
  e.shape(true, 1.6);
  e.random(40, 1);
  e.settings(method("genetic"));
  finish(e, 1e6);
  Engine::Status s = e.status();
  check(e.finished() && s.largest < 1e-7 && s.charge == 0, "genetic search on the torus", s.largest, 0);
  double alone = 1e300;
  for (int seed = 1; seed < 6; seed++) alone = std::min(alone, relaxed(40, seed, 1, true, 1.6).status().energy);
  check(s.energy <= alone + 1e-7, "is at least as good as five relaxations", s.energy, alone);
}

static void thermal()
{
  // Two charges on a sphere at a distance d. All d^2 are equally likely without forces, so <E> = int exp(-1 / dT) dd / int exp(-1 / dT) d dd.
  double T = 0.8, up = 0, down = 0;
  for (int k = 0; k < 200000; k++) { double d = 2 * (k + 0.5) / 200000, w = std::exp(-1 / (d * T));  up += w;  down += w * d; }
  Engine e;
  e.random(2, 3);
  Settings s = method("montecarlo");
  double unit = e.system().unit_energy();
  s.temperature = T / unit;
  s.movement = 0.5;
  s.automatic = false;
  e.settings(s);
  e.run(1000);
  double sum = 0;
  int many = 400000;
  for (int k = 0; k < many; k++) { e.run(1);  sum += 1 / norm(e.system().r[0] - e.system().r[1]); }
  close_to(sum / many, up / down, 0.01, "mean energy at a temperature");

  // The best packings of discs: 12 at the corners of an icosahedron, 24 at those of a snub cube
  for (auto [N, d] : std::vector<std::pair<int, double>>{{4, 1.632993162}, {6, 1.414213562}, {12, 1.051462224}, {24, 0.744206}})
  {
    double most = 0;
    for (int seed = 1; seed < 5; seed++)
    {
      Engine p;
      p.random(N, seed);
      p.settings(method("discs"));
      double before = p.status().closest;
      for (int k = 0; k < 20; k++) { p.run(50);  double now = p.status().closest;  check(now >= before * 0.999 || k == 0, "discs do not overlap", now, before); }
      finish(p, 30000);
      most = std::max(most, p.status().closest);
    }
    close_to(most, d, 1e-4, "hard discs");
  }
  Engine h = relaxed(100, 1);
  Settings warm = method("thermal");
  double cold = h.status().energy;
  h.settings(warm);
  h.run(500);
  check(h.status().energy > cold && h.status().energy < cold * 1.01, "relaxation with noise", h.status().energy, cold);
}

static void local()
{
  Engine all, near;
  for (Engine* e : {&all, &near}) e->random(12, 2);
  Settings s = method("relax");
  all.settings(s);
  s.method = "local";
  s.degree = 6;                                                                  // far enough to reach everybody
  near.settings(s);
  finish(all);
  finish(near);
  close_to(near.status().energy, all.status().energy, 1e-5, "local relaxation that reaches everybody");
  Engine e = relaxed(200, 3);
  Settings springs = method("springs");
  auto mean = [](std::vector<double> v) { double sum = 0;  for (double x : v) sum += x;  return sum / v.size(); };
  double before = mean(e.values("strain"));
  int defects = e.status().defects;
  e.settings(springs);
  finish(e, 20000);
  check(mean(e.values("strain")) < before && e.status().defects == defects, "springs make edges more alike", mean(e.values("strain")), before);
}

static void editing()
{
  Engine e = relaxed(50, 1);
  Points r = e.system().r;
  e.remove({7, 3, 7});
  check(e.size() == 48 && norm(e.system().r[3] - r[4]) == 0 && norm(e.system().r[6] - r[8]) == 0, "the others keep their order");
  e.add({0, 0, 5});
  check(e.size() == 49 && norm(e.system().r[48] - Vec3{0, 0, 1}) < 1e-15, "a new particle is the last one, and on the surface");
  check(!e.finished(), "the method goes on after a change");
  e.move(2, {1, 1, 1});
  close_to(norm(e.system().r[2]), 1, 1e-15, "a moved particle stays on the surface");
  finish(e);
  check(e.finished() && e.status().largest < 1e-9, "and arrives again");
  e.add_random();
  e.remove_random();
  check(e.size() == 49, "one more and one less");
  double lowest = e.lowest();
  Settings hot = method("montecarlo");
  hot.temperature = 1;
  e.settings(hot);
  e.run(100);
  check(e.status().energy > lowest, "it is warm");
  e.show_lowest();
  close_to(e.status().energy, lowest, 1e-9, "back to the lowest energy");
  bool refused = false;
  try { Engine two;  two.random(2, 1);  two.remove({0}); } catch (const std::exception&) { refused = true; }
  check(refused, "one particle alone is refused");
  // Two particles in one place
  Points same = r;
  same[1] = same[0];
  e.points(same);
  e.settings(method("fire"));
  e.run(10);
  check(!e.message().empty() && !e.finished(), "two particles in one place are noticed");
  e.move(0, {0.3, -0.4, 0.1});
  finish(e);
  check(e.finished(), "and it goes on when one has been moved");
  // The same seed leads to the same place.
  check(relaxed(80, 9).status().energy == relaxed(80, 9).status().energy, "runs can be repeated");
}

static void caps()
{
  // Single particles with five neighbours in a perfect lattice: a pentagon with sides of 1
  Engine e;
  e.icosahedral(8, 0);
  Cap c = e.cap(0);
  check(c.sides == 5 && c.regular && c.inside.size() == 1 && c.border.size() == 5, "a pentagon");
  check(e.cap(0).border == e.cap(e.triangulation().neighbours[e.triangulation().start[0]]).border, "a particle next to it will do");
  // Scars of a large crystal. After a turn by 72 degrees the border should still fit to the inside: no new defects appear at a regular cap.
  int found = 0, regular = 0, fits = 0;
  for (int seed = 1; seed <= 6; seed++)
  {
    Engine s;
    s.random(700, seed);
    s.settings(method("fire"));
    finish(s, 3000);
    Engine::Status before = s.status();
    std::vector<int> label;
    s.triangulation().scars(&label);
    Triangulation t = s.triangulation();
    std::set<int> done;
    for (int i = 0; i < s.size(); i++)
    {
      if (label[i] < 0 || done.count(label[i])) continue;
      done.insert(label[i]);
      Cap cap = s.cap(i);
      int charge = 0;
      for (int k : cap.inside) charge += 6 - t.degree(k);
      if (charge != 1 || cap.empty()) continue;
      found++;
      check(cap.sides == 5, "a scar with the charge one has five sides", cap.sides, 5);
      if (!cap.regular) continue;
      regular++;
      check(cap.border.size() % 5 == 0, "equal sides");
      Points r = s.system().r;
      s.turn(cap.inside, 2 * M_PI / 5, cap.border);
      Engine::Status after = s.status();
      fits += after.defects <= before.defects + 2;
      s.points(r);
    }
  }
  std::printf("  %d scars, %d regular, %d fit after a turn\n", found, regular, fits);
  check(found > 40 && regular > found / 2 && fits > 0.8 * regular, "caps");
}

int main(int argc, char** argv)
{
  const std::pair<const char*, std::function<void()>> all[] = {{"surfaces", surfaces}, {"interactions", interactions}, {"triangulations", triangulations},
    {"constructions", constructions}, {"minima", minima}, {"searches", searches}, {"thermal", thermal}, {"local", local}, {"editing", editing}, {"caps", caps}};
  for (const auto& [name, test] : all)
  {
    if (argc > 1 && std::strcmp(argv[1], name)) continue;
    auto from = std::chrono::steady_clock::now();
    int before = failures;
    test();
    std::printf("%-16s %s  %.1f s\n", name, failures == before ? "passed" : "FAILED", std::chrono::duration<double>(std::chrono::steady_clock::now() - from).count());
  }
  std::printf(failures ? "%d checks failed.\n" : "All tests passed.\n", failures);
  return failures ? 1 : 0;
}
