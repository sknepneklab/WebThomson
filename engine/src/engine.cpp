/* This file is part of WebThomson. After Shell.java of the Thomson Applet by Cris Cecka. */

#include "engine.hpp"
#include "construct.hpp"

#include <algorithm>
#include <limits>

void Engine::check(std::size_t N)
{
  if (N > static_cast<std::size_t>(MOST)) throw std::runtime_error("This would make " + std::to_string(N) + " particles. The most is " + std::to_string(MOST) + ".");
  if (N < static_cast<std::size_t>(LEAST)) throw std::runtime_error("There have to be at least two particles.");
}

// --------------------------------------------------------------------- the model

void Engine::shape(bool torus, double ratio)
{
  if (torus && !(ratio > 1)) throw std::runtime_error("The torus has to have a hole: R / r must be larger than 1.");
  m_s.surface = torus ? Surface::torus(ratio) : Surface::sphere();
  for (Vec3& p : m_s.r) p = m_s.surface.project(p);
  touched();
}

void Engine::power(int n)
{
  if (n < 0 || n > Interaction::most) throw std::runtime_error("The exponent must be between 0 and " + std::to_string(Interaction::most) + ".");
  if (n == m_s.pot.power) return;
  m_s.pot.power = n;
  touched();
}

void Engine::sums(System::Sum how, double theta)
{
  if (how == m_s.sum && theta == m_s.theta) return;
  m_s.sum = how;
  m_s.theta = std::clamp(theta, 0.05, 1.0);
  touched();
}

void Engine::settings(const Settings& s)
{
  if (m_method && s.method == m_settings.method) m_method->change(s);
  else m_method = make_method(s);
  if (s.method != m_settings.method || s.watch != m_settings.watch) changed();
  m_settings = s;
}

// --------------------------------------------------------------------- particles

void Engine::touched()
{
  m_message.clear();
  m_s.refined = false;
  if (m_method) m_method->restart(m_s);
  changed();
}

void Engine::replace(Points r)
{
  check(r.size());
  m_s.r = std::move(r);
  m_steps = 0;
  touched();
}

void Engine::random(int N, int seed)
{
  check(N);
  m_s.rng.reseed(seed);
  Points r(N);
  for (Vec3& p : r) p = m_s.surface.random(m_s.rng);
  replace(std::move(r));
}

void Engine::spiral(int N, double twist)
{
  check(N);
  replace(m_s.surface.spiral(N, twist));
}

void Engine::icosahedral(int m, int n)
{
  if (m < 0 || n < 0) throw std::runtime_error("m and n cannot be negative.");
  check(10 * (m * m + m * n + n * n) + 2);
  replace(::icosahedral(m, n));
}

void Engine::points(const Points& r)
{
  Points on;
  for (const Vec3& p : r)
  {
    if (!std::isfinite(norm2(p))) throw std::runtime_error("Some coordinates are not numbers.");
    on.push_back(m_s.surface.project(p));
  }
  replace(std::move(on));
}

void Engine::add(const Vec3& at)
{
  adopt();
  check(m_s.r.size() + 1);
  m_s.r.push_back(m_s.surface.project(at));
  touched();
}

void Engine::add_random() { add(m_s.surface.random(m_s.rng)); }

void Engine::remove(std::vector<int> which)
{
  adopt();
  std::sort(which.begin(), which.end());
  which.erase(std::unique(which.begin(), which.end()), which.end());
  if (which.empty() || which.front() < 0 || which.back() >= size()) return;
  check(m_s.r.size() - which.size());
  Points left;
  std::size_t k = 0;
  for (int i = 0; i < size(); i++)
    if (k < which.size() && which[k] == i) k++;
    else left.push_back(m_s.r[i]);
  m_s.r = std::move(left);
  touched();
}

void Engine::remove_random() { remove({m_s.rng.below(size())}); }

void Engine::move(int i, const Vec3& to)
{
  if (i < 0 || i >= size()) return;
  adopt();
  m_s.r[i] = m_s.surface.project(to);
  touched();
}

void Engine::add_midpoints()
{
  Triangulation t = triangulation();
  adopt();
  check(m_s.r.size() + t.neighbours.size() / 2);
  int N = size();
  for (int i = 0; i < N; i++)
    for (int k = t.start[i]; k < t.start[i + 1]; k++)
      if (int j = t.neighbours[k]; j > i) m_s.r.push_back(m_s.surface.project((m_s.r[i] + m_s.r[j]) * 0.5));
  touched();
}

void Engine::add_centres()
{
  Triangulation t = triangulation();
  adopt();
  check(m_s.r.size() + t.triangles.size());
  for (std::size_t k = 0; k < t.triangles.size(); k++)
  {
    auto [a, b, c] = t.triangles[k];
    Vec3 middle = (m_s.r[a] + m_s.r[b] + m_s.r[c]) * (1.0 / 3);
    // With three particles on a great circle the middle is the centre of the sphere, and the two triangles are its halves.
    m_s.r.push_back(norm2(middle) > 1e-12 ? m_s.surface.project(middle) : t.centres[k]);
  }
  touched();
}

void Engine::turn(const std::vector<int>& which, double angle, const std::vector<int>& around)
{
  adopt();
  Vec3 middle;
  int many = 0;
  for (int i : around) if (i >= 0 && i < size()) { middle += m_s.r[i];  many++; }
  if (!many || norm2(middle) < 1e-20) return;
  middle = m_s.surface.project(middle * (1.0 / many));
  Vec3 axis = m_s.surface.normal(middle);
  for (int i : which) if (i >= 0 && i < size()) m_s.r[i] = m_s.surface.project(middle + turned(m_s.r[i] - middle, axis, angle));
  touched();
}

// ----------------------------------------------------------------------- running

int Engine::run(int n)
{
  if (!m_method) settings(m_settings);
  if (!m_message.empty()) return 0;
  Points before = m_s.r;
  int done = 0;
  while (done < n && !m_method->finished())
  {
    m_method->step(m_s);
    done++;
  }
  m_steps += done;
  changed();
  double sum = 0;
  for (const Vec3& p : m_s.r) sum += norm2(p);
  if (!std::isfinite(sum))
  {
    m_s.r = std::move(before);
    touched();
    m_message = "Two particles have come too close to each other. Move one of them, or start again.";
    return done - 1;
  }
  return done;
}

double Engine::lowest() const
{
  auto found = m_lowest.find(key());
  return found == m_lowest.end() ? std::numeric_limits<double>::quiet_NaN() : found->second.first;
}

void Engine::show_lowest()
{
  auto found = m_lowest.find(key());
  if (found == m_lowest.end()) throw std::runtime_error("There is no such system yet.");
  m_s.r = found->second.second;
  touched();
}

// ------------------------------------------------------------------------- views

const Points& Engine::shown() const
{
  const Points* trial = m_settings.watch && m_method ? m_method->trial() : nullptr;
  return trial && trial->size() == m_s.r.size() ? *trial : m_s.r;
}

const Triangulation& Engine::triangulation()
{
  if (m_triangulated) return m_triangulation;
  const Triangulation* own = m_method ? m_method->connections() : nullptr;
  m_triangulation = own ? *own : triangulate(m_s.surface, shown());
  m_triangulated = true;
  return m_triangulation;
}

void Engine::measure()
{
  if (m_fresh) return;
  const Points& r = shown();
  m_energy = m_s.approximate() ? m_s.pot.tree(r, m_s.theta, &m_force, &m_each) : m_s.pot.all_pairs(r, &m_force, &m_each);
  for (int i = 0; i < size(); i++) m_force[i] = m_s.surface.tangent(m_force[i], r[i]);
  m_fresh = true;
  if (m_s.approximate() || !std::isfinite(m_energy)) return;
  auto [at, first] = m_lowest.try_emplace(key(), m_energy, r);
  if (!first && m_energy < at->second.first) at->second = {m_energy, r};
}

Engine::Status Engine::status()
{
  measure();
  const Triangulation& t = triangulation();
  const Points& r = shown();
  Status s{};
  s.energy = m_energy;
  s.approximate = m_s.approximate();
  s.complete = t.complete;
  double most = 0, sum = 0, unit = m_s.unit_force(), least = std::numeric_limits<double>::infinity();
  for (const Vec3& f : m_force) { double f2 = norm2(f);  most = std::max(most, f2);  sum += f2; }
  s.largest = std::sqrt(most) / unit;
  s.typical = std::sqrt(sum / size()) / unit;
  if (t.complete)
  {
    std::vector<int> label;
    t.scars(&label);
    for (int i = 0; i < size(); i++)
    {
      int z = t.degree(i);
      s.counts[std::clamp(z, 4, 8) - 4]++;
      s.charge += 6 - z;
      s.defects += z != 6;
      s.scars = std::max(s.scars, label[i] + 1);
    }
  }
  // The closest particle is a neighbour in the triangulation. Only across the hole of a thick torus this need not be so.
  if (t.complete && (!m_s.surface.is_torus() || size() > 4000))
  {
    for (int i = 0; i < size(); i++) for (int k = t.start[i]; k < t.start[i + 1]; k++) if (int j = t.neighbours[k]; j != i) least = std::min(least, norm2(r[i] - r[j]));
  }
  else
    for (int i = 0; i < size(); i++) for (int j = 0; j < i; j++) least = std::min(least, norm2(r[i] - r[j]));
  s.closest = std::sqrt(least);
  // A disc that reaches half way to the closest particle: a cap of the sphere, or on the torus roughly a flat disc
  s.covered = m_s.surface.is_torus() ? size() * M_PI * least / 4 / m_s.surface.area() : size() * (1 - std::cos(std::asin(std::min(1.0, s.closest / 2)))) / 2;
  return s;
}

Method::Report Engine::report() const
{
  Method::Report out;
  if (m_method) m_method->report(out);
  return out;
}

std::vector<double> Engine::values(const std::string& name)
{
  const Triangulation& t = triangulation();
  const Points& r = shown();
  std::vector<double> out(size(), 0);
  if (name == "energy" || name == "force")
  {
    measure();
    if (name == "energy") return m_each;
    for (int i = 0; i < size(); i++) out[i] = norm(m_force[i]) / m_s.unit_force();
    return out;
  }
  if (name == "scar") { auto charge = t.scars();  return {charge.begin(), charge.end()}; }
  if (t.triangles.empty()) return std::vector<double>(size(), std::numeric_limits<double>::quiet_NaN());
  double a = std::sqrt(m_s.surface.area() * 4 / (std::sqrt(3.0) * t.triangles.size()));                  // all triangles equilateral
  for (int i = 0; i < size(); i++)
  {
    double least = std::numeric_limits<double>::infinity();
    for (int k = t.start[i]; k < t.start[i + 1]; k++)
    {
      if (t.neighbours[k] == i) continue;
      double l = norm(r[i] - r[t.neighbours[k]]);
      least = std::min(least, l);
      if (name == "strain") out[i] += (l / a - 1) * (l / a - 1);
    }
    if (name == "neighbours") out[i] = t.degree(i);
    if (name == "distance") out[i] = least / a;
  }
  return out;
}
