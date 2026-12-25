/* This file is part of WebThomson. After ShellRelax.java, ShellAutoAlgMaxCross.java, SphereThermalRelax.java,
 * ShellLocalRelax.java, ShellLocalMC.java, SphereKrauth.java, ShellSpring.java and SphereGenetic.java of the Thomson Applet by
 * Cris Cecka. FIRE and basin hopping are new. notes/differences.md says what has changed and why. */

#include "methods.hpp"

#include <algorithm>
#include <limits>
#include <numeric>

namespace
{
  constexpr double NEVER = std::numeric_limits<double>::infinity();

  /** Gaussian or uniform displacement along the surface */
  Vec3 moved(System& s, const Vec3& at, double length) { return s.surface.project(at + s.rng.direction() * length); }
}

// ------------------------------------------------------------------------ FIRE

/** Bitzek et al., Phys. Rev. Lett. 97, 170201 (2006), with the semi-implicit Euler steps and the half step back of
 *  Guenole et al., Comput. Mater. Sci. 175, 109584 (2020). Velocities stay tangent to the surface, and no particle moves
 *  further than a tenth of the distance between neighbours at once, so a random start cannot explode. */
void Fire::step(System& s, Points& r)
{
  const int N = static_cast<int>(r.size()), n = s.pot.power;
  const double a = s.spacing(), unit = s.unit_force();
  // The longest stable time step follows from the stiffness of a pair of neighbours, for a mass of 1. The number in front was
  // found by trying: 0.63 is too much for n = 12, and all exponents get five times slower once the step is too long.
  const double longest = 0.45 / std::sqrt(unit * (n + 1) / a);
  if (static_cast<int>(m_v.size()) != N)
  {
    m_v.assign(N, {});
    m_dt = 0.25 * longest;
    m_alpha = 0.1;
    m_downhill = 0;
  }
  s.forces(r, m_f);
  double power = 0, vv = 0, ff = 0, most = 0;
  for (int i = 0; i < N; i++)
  {
    m_f[i] = s.surface.tangent(m_f[i], r[i]);
    double f2 = norm2(m_f[i]);
    most = std::max(most, f2);
    ff += f2;
    vv += norm2(m_v[i]);
    power += dot(m_f[i], m_v[i]);
  }
  m_largest = std::sqrt(most) / unit;
  if (power > 0)
  {
    if (++m_downhill > 5) { m_dt = std::min(1.1 * m_dt, longest);  m_alpha *= 0.99; }
  }
  else if (vv > 0)
  {
    for (int i = 0; i < N; i++) { r[i] = s.surface.project(r[i] - m_v[i] * (0.5 * m_dt));  m_v[i] = {}; }
    m_dt = std::max(0.5 * m_dt, 0.02 * longest);
    m_alpha = 0.1;
    m_downhill = 0;
    vv = 0;
  }
  vv = 0;
  for (int i = 0; i < N; i++) { m_v[i] += m_f[i] * m_dt;  vv += norm2(m_v[i]); }
  double mix = ff > 0 ? m_alpha * std::sqrt(vv / ff) : 0, fastest = 0;
  for (int i = 0; i < N; i++) { m_v[i] = m_v[i] * (1 - m_alpha) + m_f[i] * mix;  fastest = std::max(fastest, norm2(m_v[i])); }
  double far = std::sqrt(fastest) * m_dt, factor = far > 0.1 * a ? 0.1 * a / far : 1;
  for (int i = 0; i < N; i++)
  {
    m_v[i] *= factor;
    r[i] = s.surface.project(r[i] + m_v[i] * m_dt);
    m_v[i] = s.surface.tangent(m_v[i], r[i]);
  }
}

namespace
{
  class FireMethod : public Method
  {
  public:
    using Method::Method;

    void restart(System&) override { m_fire.reset();  m_done = m_stuck = false;  m_least = NEVER;  m_since = 0; }
    void change(const Settings& s) override { Method::change(s);  m_done = m_stuck = false;  m_least = NEVER;  m_since = 0; }
    void step(System& s) override
    {
      m_fire.step(s, s.r);
      if (m_fire.largest() < set.tolerance) m_done = true;
      if (!s.approximate()) return;
      // The forces from the tree are not exact, so at some point they lead nowhere.
      if (m_fire.largest() < 0.8 * m_least) { m_least = m_fire.largest();  m_since = 0; }
      else if (++m_since > 250)
      {
        if (s.sum == System::Sum::AUTOMATIC) { s.refined = true;  m_fire.reset(); }
        else m_done = m_stuck = true;
      }
    }
    bool finished() const override { return m_done; }
    std::string message() const override
    {
      return m_stuck ? "The approximate forces do not lead any further. Choose exact sums to get to the minimum." : "This is a minimum of the energy.";
    }
    void report(Report& out) const override { out.push_back({"step", m_fire.timestep()}); }

  private:
    Fire m_fire;
    bool m_done = false, m_stuck = false;
    double m_least = NEVER;
    int m_since = 0;
  };

  // ------------------------------------------------------------- steepest descent

  /** Relaxation: move every particle along its force. The rule for the length of the step is that of the applet, and so is the
   *  heuristic that changes it: "Auto" there. Local relaxation, relaxation with noise and edge springs differ in the forces. */
  class Descent : public Method
  {
  public:
    explicit Descent(const Settings& s) : Method(s), m_step(s.step) {}

    void change(const Settings& s) override
    {
      if (s.step != set.step || (!s.automatic && set.automatic)) { m_step = s.step;  begin(); }
      if (s.automatic != set.automatic || s.degree != set.degree) begin();
      Method::change(s);
    }
    void restart(System&) override { m_step = set.step;  begin(); }

    void step(System& s) override
    {
      push(s, m_f);
      double measure = advance(s, m_step);
      if (set.automatic) adapt(s, measure);
      if (m_largest < set.tolerance || (set.automatic && m_step < 6e-5)) m_done = true;
    }

    bool finished() const override { return m_done; }
    std::string message() const override
    {
      return m_largest < set.tolerance ? "This is a minimum of the energy." : "The steps have become too small to go on. The largest force that is left is shown below the picture.";
    }
    void report(Report& out) const override { out.push_back({"step", m_step}); }

  protected:
    virtual void push(System& s, Points& f) { s.forces(s.r, f); }
    virtual double energy(System& s) { return s.energy(s.r); }

    /** Returns the square of the largest torque, as the applet does. */
    double advance(System& s, double step)
    {
      int N = s.size(), n = std::max(1, s.pot.power);
      double most = 0, lever = s.surface.is_torus() ? s.surface.tube() : 1;
      for (int i = 0; i < N; i++)
      {
        if (s.surface.is_torus()) m_f[i] = s.surface.tangent(m_f[i], s.r[i]);
        most = std::max(most, norm2(s.surface.tangent(m_f[i], s.r[i])));
      }
      m_largest = std::sqrt(most) / s.unit_force();
      double torque2 = most * lever * lever / (n * n);                           // forces of the applet do not have the factor n
      if (torque2 == 0) return 0;
      m_factor = step / (N * std::pow(torque2, 0.5 - 0.5 / (2 * s.pot.power + 3))) / n;
      double reach = m_factor * std::sqrt(most), a = s.spacing();
      if (reach > a) m_factor *= a / reach;                                      // new: never further than to the next particle
      for (int i = 0; i < N; i++) s.r[i] = s.surface.project(s.r[i] + m_f[i] * m_factor);
      return torque2;
    }

    void begin() { m_measure = NEVER;  m_energy = -NEVER;  m_fell = true;  m_wavers = m_tested = m_done = false; }

    void adapt(System& s, double measure)
    {
      bool falls = measure < m_measure;
      if (falls != m_fell && m_wavers) { m_step *= 0.9;  m_wavers = false; }
      else if (falls != m_fell) m_wavers = true;
      else if (m_fell) { m_step *= 1.01;  m_wavers = false; }
      else if (!m_tested) { m_energy = energy(s);  m_tested = true; }
      else
      {
        m_step *= energy(s) > m_energy ? 0.5 : 1.1;
        m_wavers = m_tested = false;
      }
      m_fell = falls;
      m_measure = measure;
    }

    Points m_f;
    double m_step, m_factor = 0, m_largest = NEVER;
    double m_measure = NEVER, m_energy = -NEVER;
    bool m_fell = true, m_wavers = false, m_tested = false, m_done = false;
  };

  /** Forces only from particles that are a few steps away along the triangulation */
  class LocalRelax : public Descent
  {
  public:
    using Descent::Descent;
    std::string message() const override { return "The forces between close particles are in balance."; }

  protected:
    void push(System& s, Points& f) override { local(s, f); }
    double energy(System& s) override { return local(s, m_other); }

  private:
    double local(System& s, Points& f)
    {
      int N = s.size(), n = s.pot.power;
      double total = 0, factor = std::max(1, n);
      Triangulation t = triangulate(s.surface, s.r);
      f.assign(N, {});
      std::vector<int> seen(N, -1), list;
      for (int i = 0; i < N; i++)
      {
        list.assign(1, i);
        seen[i] = i;
        for (int d = 0, from = 0; d < set.degree; d++)
        {
          int to = static_cast<int>(list.size());
          for (; from < to; from++)
            for (int m = t.start[list[from]]; m < t.start[list[from] + 1]; m++)
            {
              int j = t.neighbours[m];
              if (seen[j] == i) continue;
              seen[j] = i;
              list.push_back(j);
              if (j < i) continue;                                               // each pair once
              Vec3 apart = s.r[i] - s.r[j];
              double r2 = norm2(apart), e = s.pot.energy(r2);
              Vec3 F = apart * (factor * (n == 0 ? 1 : e) / r2);
              f[i] += F;
              f[j] -= F;
              total += e;
            }
        }
      }
      return total;
    }
    Points m_other;
  };

  /** A step downhill, and then a random one that is accepted or not at a temperature */
  class ThermalRelax : public Descent
  {
  public:
    using Descent::Descent;
    void step(System& s) override
    {
      push(s, m_f);
      advance(s, m_step);
      double kT = set.temperature * s.unit_energy();
      int accepted = 0;
      s.pot.load(s.r);
      for (int i = 0; i < s.size(); i++)
      {
        double length = 0.5 * std::abs(s.rng.normal()) * m_factor * norm(s.surface.tangent(m_f[i], s.r[i]));
        Vec3 to = moved(s, s.r[i], length);
        double dE = s.pot.change(i, to);
        if (dE <= 0 || s.rng.uniform() < std::exp(-dE / kT)) { s.r[i] = to;  s.pot.place(i, to);  accepted++; }
      }
      m_acceptance = 0.9 * m_acceptance + 0.1 * accepted / s.size();
    }
    bool finished() const override { return false; }
    void report(Report& out) const override { Descent::report(out);  out.push_back({"acceptance", m_acceptance}); }

  private:
    double m_acceptance = 0.5;
  };

  /** The edges of the triangulation as springs. All want the length they would have if every triangle were equilateral. */
  class Springs : public Descent
  {
  public:
    using Descent::Descent;
    void restart(System& s) override { Descent::restart(s);  m_t = Triangulation(); }
    const Triangulation* connections() const override { return m_t.triangles.empty() ? nullptr : &m_t; }
    std::string message() const override { return "The springs are as relaxed as they can be."; }

    void step(System& s) override
    {
      if (m_t.triangles.empty()) m_t = triangulate(s.surface, s.r);
      if (m_t.triangles.empty()) { m_done = true;  return; }
      double most = 0;
      springs(s, &m_f);
      for (int i = 0; i < s.size(); i++) { m_f[i] = s.surface.tangent(m_f[i], s.r[i]);  most = std::max(most, norm2(m_f[i])); }
      m_largest = std::sqrt(most) / s.spacing();
      if (most > 0)
      {
        // In the applet the particle with the largest force moves by step / N, however small the force is.
        m_step = std::min(m_step, 0.25 * s.size() * std::sqrt(most));             // more than this overshoots
        double factor = m_step / (s.size() * std::sqrt(most));
        for (int i = 0; i < s.size(); i++) s.r[i] = s.surface.project(s.r[i] + m_f[i] * factor);
      }
      if (set.automatic) adapt(s, most);
      if (m_largest < set.tolerance || m_step < 1e-9) m_done = true;
    }

  protected:
    double energy(System& s) override { return springs(s, nullptr); }

  private:
    double springs(System& s, Points* f)
    {
      double a = std::sqrt(s.surface.area() * 4 / (std::sqrt(3.0) * m_t.triangles.size())), total = 0;
      if (f) f->assign(s.size(), {});
      for (int i = 0; i < s.size(); i++)
        for (int m = m_t.start[i]; m < m_t.start[i + 1]; m++)
        {
          int j = m_t.neighbours[m];
          if (j < i) continue;
          Vec3 d = s.r[i] - s.r[j];
          double l = norm(d);
          if (l < 1e-12) continue;
          total += 0.5 * (l - a) * (l - a);
          if (!f) continue;
          d *= (a - l) / l;
          (*f)[i] += d;
          (*f)[j] -= d;
        }
      return total;
    }
    Triangulation m_t;
  };

  // --------------------------------------------------------------- Monte Carlo

  /** Metropolis Monte Carlo. One step is one attempt per particle. */
  class MonteCarlo : public Method
  {
  public:
    explicit MonteCarlo(const Settings& s) : Method(s), m_length(s.movement) {}
    void change(const Settings& s) override
    {
      if (s.movement != set.movement || !s.automatic) m_length = s.movement;
      Method::change(s);
    }
    void step(System& s) override
    {
      double kT = set.temperature * s.unit_energy(), length = m_length * s.spacing();
      int accepted = 0;
      s.pot.load(s.r);
      for (int i = 0; i < s.size(); i++)
      {
        Vec3 to = moved(s, s.r[i], length);
        double dE = s.pot.change(i, to);
        if (dE <= 0 || s.rng.uniform() < std::exp(-dE / kT)) { s.r[i] = to;  s.pot.place(i, to);  accepted++; }
      }
      double share = static_cast<double>(accepted) / s.size();
      m_acceptance += 0.1 * (share - m_acceptance);
      if (set.automatic) m_length = std::clamp(m_length * (1 + 0.1 * (share - 0.4)), 1e-7, 1.0);
    }
    void report(Report& out) const override { out.push_back({"movement", m_length});  out.push_back({"acceptance", m_acceptance}); }

  private:
    double m_length, m_acceptance = 0.4;
  };

  /** Hard discs that grow whenever there is room, after the annealing of W. Krauth, Markov Processes Relat. Fields 8, 215 (2002).
   *  In the applet the distance starts at 0 and only neighbours in the triangulation are checked; here no two discs ever overlap. */
  class HardDiscs : public Method
  {
  public:
    explicit HardDiscs(const Settings& s) : Method(s), m_length(s.movement) {}
    void change(const Settings& s) override
    {
      if (s.movement != set.movement || !s.automatic) m_length = s.movement;
      Method::change(s);
    }
    void restart(System&) override { m_d2 = 0;  m_length = set.movement; }
    void step(System& s) override
    {
      int N = s.size(), accepted = 0;
      if (m_d2 == 0) m_d2 = closest(s);
      m_x.resize(N);  m_y.resize(N);  m_z.resize(N);
      for (int i = 0; i < N; i++) { m_x[i] = s.r[i].x;  m_y[i] = s.r[i].y;  m_z[i] = s.r[i].z; }
      for (int k = 0; k < N; k++)
      {
        int i = s.rng.below(N);
        Vec3 to = moved(s, s.r[i], s.rng.normal() * m_length * s.spacing());
        if (!room(i, to)) continue;
        s.r[i] = to;
        m_x[i] = to.x;  m_y[i] = to.y;  m_z[i] = to.z;
        accepted++;
      }
      double share = static_cast<double>(accepted) / N;
      m_acceptance += 0.1 * (share - m_acceptance);
      if (set.automatic) m_length = std::clamp(m_length * (1 + 0.1 * (share - 0.4)), 1e-13, 1.0);
      if (s.rng.uniform() < set.growth) m_d2 = 0.5 * (m_d2 + closest(s));
      if (m_length < 1e-10) m_done = true;
    }
    bool finished() const override { return m_done; }
    std::string message() const override { return "The discs are jammed. None of them can grow any further."; }
    void report(Report& out) const override
    {
      out.push_back({"movement", m_length});
      out.push_back({"acceptance", m_acceptance});
      out.push_back({"disc", std::sqrt(m_d2)});
    }

  private:
    bool room(int i, const Vec3& to) const
    {
      int N = static_cast<int>(m_x.size());
      for (int from = 0; from < N; from += 64)
      {
        int bad = 0;
        for (int j = from, last = std::min(N, from + 64); j < last; j++)
        {
          double dx = to.x - m_x[j], dy = to.y - m_y[j], dz = to.z - m_z[j];
          bad += (dx * dx + dy * dy + dz * dz < m_d2) & (j != i);
        }
        if (bad) return false;
      }
      return true;
    }
    static double closest(const System& s)
    {
      double least = NEVER;
      for (int i = 0; i < s.size(); i++) for (int j = 0; j < i; j++) least = std::min(least, norm2(s.r[i] - s.r[j]));
      return least;
    }
    std::vector<double> m_x, m_y, m_z;
    double m_length, m_d2 = 0, m_acceptance = 0.4;
    bool m_done = false;
  };

  // ------------------------------------------------------------------- searches

  /** Find the minimum next to a configuration, a step at a time */
  class Quench
  {
  public:
    void start(Points r) { m_r = std::move(r);  m_fire.reset();  m_steps = 0;  m_done = false; }
    void step(System& s, double tolerance)
    {
      m_fire.step(s, m_r);
      if (m_fire.largest() < tolerance || ++m_steps > 20000) m_done = true;
    }
    bool done() const { return m_done; }
    const Points& at() const { return m_r; }

  private:
    Points m_r;
    Fire m_fire;
    int m_steps = 0;
    bool m_done = false;
  };
  constexpr double ROUGH = 1e-4, FINE = 1e-8;                                    // tolerances for an attempt and for a new lowest energy

  /** Basin hopping: Wales and Doye, J. Phys. Chem. A 101, 5111 (1997). Change the configuration, go to the next minimum, and
   *  accept it or not by the Metropolis rule. One step is one step of the minimiser. */
  class BasinHopping : public Method
  {
  public:
    explicit BasinHopping(const Settings& s) : Method(s), m_shake(s.shake) {}
    void change(const Settings& s) override
    {
      if (s.shake != set.shake || !s.automatic) m_shake = s.shake;
      Method::change(s);
    }
    void restart(System&) override
    {
      m_state = BEGIN;
      m_hops = 0;
      m_shake = set.shake;
      m_accepted = 0.5;
      m_lowest = NEVER;
      for (auto& t : m_trace) t.clear();
    }

    void step(System& s) override
    {
      if (m_state == BEGIN) { m_quench.start(s.r);  m_state = FIRST; }
      m_quench.step(s, m_state == POLISH ? FINE : ROUGH);
      if (!m_quench.done()) return;
      const Points& r = m_quench.at();
      double e = s.energy(r);
      if (m_state == FIRST) take(s, r, e);
      else if (m_state == TRY)
      {
        m_hops++;
        double dE = e - m_energy, kT = set.temperature * s.unit_energy();
        bool accept = dE <= 0 || s.rng.uniform() < std::exp(-dE / kT);
        double same = 1e-7 * s.unit_energy();
        bool new_place = std::abs(dE) > same;
        m_accepted += 0.05 * ((new_place ? accept : 1) - m_accepted);
        if (m_kind == SHAKE && set.automatic) m_shake = std::clamp(m_shake * (!new_place ? 1.05 : accept ? 1.02 : 0.98), 0.02, 1.5);
        if (accept) take(s, r, e);
        note(e);
      }
      else if (e < m_lowest) take(s, r, e);                                      // POLISH
      // A new lowest energy is worth knowing precisely.
      if (m_state != POLISH && m_energy < m_lowest - 1e-9 * std::abs(m_energy)) { m_lowest = m_energy;  m_quench.start(s.r);  m_state = POLISH;  return; }
      m_lowest = std::min(m_lowest, m_energy);
      if (!m_trace[2].empty()) m_trace[2].back() = m_lowest;
      m_quench.start(hop(s));
      m_state = TRY;
    }

    void report(Report& out) const override
    {
      out.push_back({"hops", m_hops});
      out.push_back({"acceptance", m_accepted});
      out.push_back({"shake", m_shake});
      out.push_back({"lowest", m_lowest});
    }
    const Points* trial() const override { return m_state == BEGIN ? nullptr : &m_quench.at(); }
    const std::vector<double>* trace(int k) const override { return &m_trace[k]; }

  private:
    enum State { BEGIN, FIRST, TRY, POLISH };
    enum Kind { SHAKE, JUMP, TWIST };

    void take(System& s, const Points& r, double e) { s.r = r;  m_energy = e; }
    void note(double e)
    {
      if (m_trace[0].size() >= 20000) for (auto& t : m_trace) t.erase(t.begin(), t.begin() + 10000);
      m_trace[0].push_back(e);
      m_trace[1].push_back(m_energy);
      m_trace[2].push_back(std::min(m_lowest, m_energy));
    }

    Points hop(System& s)
    {
      Points r = s.r;
      int N = s.size();
      if (set.moves == "shake") m_kind = SHAKE;
      else if (set.moves == "jump") m_kind = JUMP;
      else if (set.moves == "twist") m_kind = TWIST;
      else m_kind = static_cast<Kind>(s.rng.below(3));
      if (N < 4) m_kind = SHAKE;
      if (m_kind == SHAKE) for (Vec3& p : r) p = moved(s, p, m_shake * s.spacing() * s.rng.uniform());
      if (m_kind == TWIST)
      {
        // Turn a part of the system by a random angle, as the applet turns scars. On the torus only turns around its axis lead back to the surface.
        Vec3 axis = s.surface.is_torus() ? Vec3{0, 0, 1} : s.rng.direction();
        double angle = 2 * M_PI * s.rng.uniform(), edge = s.surface.is_torus() ? 0 : s.rng.uniform(-0.3, 0.95);
        for (Vec3& p : r) if (dot(p, axis) > edge) p = s.surface.project(turned(p, axis, angle));
      }
      if (m_kind == JUMP)
      {
        // Particles with a high energy leave for places where there is room: the middle of triangles where the potential is low.
        std::vector<double> each;
        int many = 1 + s.rng.below(std::max(1, std::min(3, N / 12)));
        for (int k = 0; k < many; k++)
        {
          s.pot.all_pairs(r, nullptr, &each);
          int i = 0;
          for (int t = 0; t < 1 + N / 8; t++) { int j = s.rng.below(N);  if (t == 0 || each[j] > each[i]) i = j; }
          Triangulation tri = triangulate(s.surface, r);
          if (tri.centres.empty()) break;
          Vec3 best;
          double least = NEVER;
          int places = static_cast<int>(tri.centres.size());
          for (int t = 0; t < 1 + places / 8; t++)
          {
            const Vec3& c = tri.centres[s.rng.below(places)];
            double e = s.pot.energy_at(c, i);
            if (e < least) { least = e;  best = c; }
          }
          r[i] = best;
        }
      }
      return r;
    }

    Quench m_quench;
    State m_state = BEGIN;
    Kind m_kind = SHAKE;
    double m_energy = NEVER, m_lowest = NEVER, m_shake, m_accepted = 0.5;
    int m_hops = 0;
    std::vector<double> m_trace[3];
  };

  /** Genetic algorithm. Two configurations are cut through the middle and a child gets one half of each, as in the applet and in
   *  Deaven and Ho, Phys. Rev. Lett. 75, 288 (1995). Then every child relaxes. */
  class Genetic : public Method
  {
  public:
    using Method::Method;
    void restart(System&) override
    {
      m_colony.clear();
      m_children.clear();
      m_generation = 0;
      m_working = m_polish = m_done = false;
      for (auto& t : m_trace) t.clear();
    }
    void change(const Settings& s) override
    {
      if (s.generations > set.generations) m_done = m_polish = false;
      Method::change(s);
    }

    void step(System& s) override
    {
      if (m_done) return;
      if (!m_working)
      {
        if (m_polish) m_quench.start(m_colony.front().r);
        else m_quench.start(next(s));
        m_working = true;
      }
      m_quench.step(s, m_polish ? std::max(FINE, set.tolerance) : ROUGH);
      if (!m_quench.done()) return;
      m_working = false;
      Organism one{m_quench.at(), s.energy(m_quench.at())};
      if (m_polish)
      {
        s.r = one.r;
        m_colony.front() = one;
        m_done = true;
        return;
      }
      if (m_generation == 0) m_colony.push_back(one);
      else m_children.push_back(one);
      double before = m_trace[2].empty() ? NEVER : m_trace[2].back();
      m_trace[0].push_back(one.energy);
      m_trace[2].push_back(std::min(before, one.energy));
      if (one.energy < before) s.r = one.r;
      if (m_generation == 0 ? static_cast<int>(m_colony.size()) >= set.colony : static_cast<int>(m_children.size()) >= set.colony) select(s);
      double sum = 0;
      for (const Organism& o : m_colony) sum += o.energy;
      m_trace[1].push_back(sum / m_colony.size());
    }

    bool finished() const override { return m_done; }
    std::string message() const override { return "The last generation is complete. This is the best of all."; }
    void report(Report& out) const override
    {
      out.push_back({"generation", std::min(m_generation, set.generations)});
      out.push_back({"tried", static_cast<double>(m_trace[0].size())});
      out.push_back({"lowest", m_trace[2].empty() ? NEVER : m_trace[2].back()});
    }
    const Points* trial() const override { return m_working ? &m_quench.at() : nullptr; }
    const std::vector<double>* trace(int k) const override { return &m_trace[k]; }

  private:
    struct Organism { Points r;  double energy; };

    Points random(System& s) const
    {
      Points r(s.size());
      for (Vec3& p : r) p = s.surface.random(s.rng);
      return r;
    }

    Points next(System& s)
    {
      if (m_generation == 0) return m_colony.empty() ? s.r : random(s);
      int n = static_cast<int>(m_colony.size());
      if (n < 2) return random(s);
      int mother = s.rng.below(n), father = (mother + 1 + s.rng.below(n - 1)) % n;
      Vec3 pivot = s.rng.direction();
      Vec3 axis = s.surface.is_torus() ? Vec3{0, 0, 1} : s.rng.direction();
      Points a = m_colony[mother].r, b = m_colony[father].r;
      double angle = 2 * M_PI * s.rng.uniform();
      for (Vec3& p : b) p = turned(p, axis, angle);                              // the father comes from any side
      auto along = [&](const Vec3& p, const Vec3& q) { return dot(p, pivot) < dot(q, pivot); };
      std::sort(a.begin(), a.end(), along);
      std::sort(b.begin(), b.end(), along);
      std::copy(b.begin() + s.size() / 2, b.end(), a.begin() + s.size() / 2);     // half of each, so that the number of particles is right
      // Particles that end up in one place would never part.
      for (Vec3& p : a) p = moved(s, p, 0.02 * s.spacing());
      return a;
    }

    void select(System& s)
    {
      std::vector<Organism> all = std::move(m_colony);
      all.insert(all.end(), std::make_move_iterator(m_children.begin()), std::make_move_iterator(m_children.end()));
      m_children.clear();
      m_colony.clear();
      std::sort(all.begin(), all.end(), [](const Organism& a, const Organism& b) { return a.energy < b.energy; });
      std::vector<Organism> rest;
      double same = 1e-6 * s.unit_energy();                                      // twins do not count
      for (Organism& o : all)
        if (static_cast<int>(m_colony.size()) < std::max(1, set.colony - 1) && (m_colony.empty() || o.energy > m_colony.back().energy + same)) m_colony.push_back(std::move(o));
        else rest.push_back(std::move(o));
      if (!rest.empty() && static_cast<int>(m_colony.size()) < set.colony) m_colony.push_back(std::move(rest[s.rng.below(static_cast<int>(rest.size()))]));      // one that is just lucky
      if (++m_generation > set.generations) m_polish = true;
    }

    std::vector<Organism> m_colony, m_children;
    Quench m_quench;
    int m_generation = 0;
    bool m_working = false, m_polish = false, m_done = false;
    std::vector<double> m_trace[3];
  };
}

std::unique_ptr<Method> make_method(const Settings& s)
{
  if (s.method == "relax") return std::make_unique<Descent>(s);
  if (s.method == "local") return std::make_unique<LocalRelax>(s);
  if (s.method == "thermal") return std::make_unique<ThermalRelax>(s);
  if (s.method == "springs") return std::make_unique<Springs>(s);
  if (s.method == "montecarlo") return std::make_unique<MonteCarlo>(s);
  if (s.method == "discs") return std::make_unique<HardDiscs>(s);
  if (s.method == "basin") return std::make_unique<BasinHopping>(s);
  if (s.method == "genetic") return std::make_unique<Genetic>(s);
  return std::make_unique<FireMethod>(s);
}
