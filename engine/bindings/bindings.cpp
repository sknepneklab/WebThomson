/* This file is part of WebThomson. The engine as a class of a WebAssembly module. */

#include <emscripten/bind.h>

#include "engine.hpp"

using namespace emscripten;

namespace
{
  template <typename T> T get(const val& o, const char* key, T otherwise) { val v = o[key];  return v.isUndefined() || v.isNull() ? otherwise : v.as<T>(); }

  /** A copy, because the memory of the module can move when it grows */
  template <typename T> val copied(const char* type, const std::vector<T>& data) { return val::global(type).new_(val(typed_memory_view(data.size(), data.data()))); }

  Points points_of(const val& flat)
  {
    std::vector<double> x = convertJSArrayToNumberVector<double>(flat);
    if (x.size() % 3) throw std::runtime_error("Three coordinates are needed for every particle.");
    Points r(x.size() / 3);
    for (std::size_t i = 0; i < r.size(); i++) r[i] = {x[3 * i], x[3 * i + 1], x[3 * i + 2]};
    return r;
  }
  std::vector<int> numbers_of(const val& list) { return convertJSArrayToNumberVector<int>(list); }

  template <typename T> std::vector<T> flat(const Points& r)
  {
    std::vector<T> out;
    out.reserve(3 * r.size());
    for (const Vec3& p : r) { out.push_back(static_cast<T>(p.x));  out.push_back(static_cast<T>(p.y));  out.push_back(static_cast<T>(p.z)); }
    return out;
  }

  class Module
  {
    //! What has gone wrong, or nothing
    template <typename F> static std::string attempt(F f)
    {
      try { f();  return ""; }
      catch (const std::exception& e) { std::string what = e.what();  return what.empty() ? "Something went wrong." : what; }
    }

  public:
    std::string shape(bool torus, double ratio) { return attempt([&] { m.shape(torus, ratio); }); }
    std::string power(int n) { return attempt([&] { m.power(n); }); }
    std::string sums(const std::string& how, double theta) { return attempt([&] { m.sums(how == "exact" ? System::Sum::EXACT : how == "tree" ? System::Sum::TREE : System::Sum::AUTOMATIC, theta); }); }
    void settings(const val& o)
    {
      Settings s;
      s.method = get<std::string>(o, "method", s.method);
      s.tolerance = get(o, "tolerance", s.tolerance);
      s.step = get(o, "step", s.step);
      s.automatic = get(o, "automatic", s.automatic);
      s.temperature = get(o, "temperature", s.temperature);
      s.movement = get(o, "movement", s.movement);
      s.degree = get(o, "degree", s.degree);
      s.growth = get(o, "growth", s.growth);
      s.moves = get<std::string>(o, "moves", s.moves);
      s.shake = get(o, "shake", s.shake);
      s.colony = get(o, "colony", s.colony);
      s.generations = get(o, "generations", s.generations);
      s.watch = get(o, "watch", s.watch);
      m.settings(s);
    }

    std::string random(int N, int seed) { return attempt([&] { m.random(N, seed); }); }
    std::string spiral(int N, double twist) { return attempt([&] { m.spiral(N, twist); }); }
    std::string icosahedral(int a, int b) { return attempt([&] { m.icosahedral(a, b); }); }
    std::string points(const val& flat) { return attempt([&] { m.points(points_of(flat)); }); }
    std::string add(double x, double y, double z) { return attempt([&] { m.add({x, y, z}); }); }
    std::string add_random() { return attempt([&] { m.add_random(); }); }
    std::string remove(const val& which) { return attempt([&] { m.remove(numbers_of(which)); }); }
    std::string remove_random() { return attempt([&] { m.remove_random(); }); }
    std::string move(int i, double x, double y, double z) { return attempt([&] { m.move(i, {x, y, z}); }); }
    std::string add_midpoints() { return attempt([&] { m.add_midpoints(); }); }
    std::string add_centres() { return attempt([&] { m.add_centres(); }); }
    std::string turn(const val& which, double angle, const val& around) { return attempt([&] { m.turn(numbers_of(which), angle, numbers_of(around)); }); }
    void again() { m.again(); }
    std::string show_lowest() { return attempt([&] { m.show_lowest(); }); }

    int run(int n) { return m.run(n); }
    bool finished() const { return m.finished(); }
    std::string message() const { return m.message(); }
    int size() const { return m.size(); }

    val cap(int i)
    {
      Cap c = m.cap(i);
      val out = val::object();
      out.set("inside", val::global("Array").call<val>("from", val(typed_memory_view(c.inside.size(), c.inside.data()))));
      out.set("border", val::global("Array").call<val>("from", val(typed_memory_view(c.border.size(), c.border.data()))));
      out.set("sides", c.sides);
      out.set("regular", c.regular);
      return out;
    }

    val status()
    {
      Engine::Status s = m.status();
      val out = val::object(), counts = val::array(), method = val::object();
      for (int k = 0; k < 5; k++) counts.set(k, s.counts[k]);
      for (const auto& [name, value] : m.report()) method.set(name, value);
      out.set("N", m.size());
      out.set("steps", m.steps());
      out.set("energy", s.energy);
      out.set("largest", s.largest);
      out.set("typical", s.typical);
      out.set("closest", s.closest);
      out.set("covered", s.covered);
      out.set("counts", counts);
      out.set("defects", s.defects);
      out.set("scars", s.scars);
      out.set("charge", s.charge);
      out.set("approximate", s.approximate);
      out.set("complete", s.complete);
      out.set("lowest", m.lowest());
      out.set("spacing", m.system().spacing());
      out.set("finished", m.finished());
      out.set("message", m.message());
      out.set("method", method);
      return out;
    }

    //! Single precision for the picture, double for files
    val positions() const { return copied("Float32Array", flat<float>(m.shown())); }
    val precise() const { return copied("Float64Array", flat<double>(m.shown())); }
    val values(const std::string& name) { return copied("Float32Array", m.values(name)); }

    val mesh()
    {
      const Triangulation& t = m.triangulation();
      std::vector<int> corners;
      for (const auto& f : t.triangles) corners.insert(corners.end(), f.begin(), f.end());
      val out = val::object();
      out.set("triangles", copied("Uint32Array", corners));
      out.set("centres", copied("Float32Array", flat<float>(t.centres)));
      out.set("start", copied("Uint32Array", t.start));
      out.set("neighbours", copied("Uint32Array", t.neighbours));
      out.set("faces", copied("Uint32Array", t.faces));
      out.set("complete", t.complete);
      return out;
    }

    //! The last entries of the record of a search, at most this many: [tried, current, lowest]
    val trace(int most) const
    {
      val out = val::array();
      for (int k = 0; k < 3; k++)
      {
        const std::vector<double>* t = m.trace(k);
        if (!t) return val::null();
        int n = static_cast<int>(t->size()), first = std::max(0, n - most);
        out.set(k, val::global("Float64Array").new_(val(typed_memory_view(n - first, t->data() + first))));
      }
      return out;
    }

  private:
    Engine m;
  };

}

EMSCRIPTEN_BINDINGS(webthomson)
{
  constant("LEAST", Engine::LEAST);
  constant("MOST", Engine::MOST);
  constant("MANY", System::MANY);
  class_<Module>("Engine")
    .constructor<>()
#define F(name) .function(#name, &Module::name)
    F(shape) F(power) F(sums) F(settings) F(random) F(spiral) F(icosahedral) F(points) F(add) F(add_random) F(remove) F(remove_random)
    F(move) F(add_midpoints) F(add_centres) F(turn) F(again) F(show_lowest) F(run) F(finished) F(message) F(size) F(cap) F(status)
    F(positions) F(precise) F(values) F(mesh) F(trace);
#undef F
}
