/* This file is part of WebThomson. Random numbers that are the same on every computer. */

#pragma once

#include <cmath>
#include <cstdint>

#include "vec3.hpp"

/** The generator is xoshiro256++ by Blackman and Vigna, started with SplitMix64. */
class Random
{
public:
  explicit Random(std::uint64_t seed = 1) { reseed(seed); }

  void reseed(std::uint64_t seed)
  {
    for (auto& s : m_state)
    {
      std::uint64_t z = (seed += 0x9e3779b97f4a7c15ull);
      z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ull;
      z = (z ^ (z >> 27)) * 0x94d049bb133111ebull;
      s = z ^ (z >> 31);
    }
    m_kept = false;
  }

  //! Uniform in [0, 1)
  double uniform() { return static_cast<double>(next() >> 11) * 0x1.0p-53; }
  double uniform(double low, double high) { return low + (high - low) * uniform(); }
  int below(int n) { return static_cast<int>(uniform() * n); }

  double normal()
  {
    if (m_kept) { m_kept = false;  return m_other; }
    double r = std::sqrt(-2 * std::log(1 - uniform())), phi = 2 * M_PI * uniform();
    m_other = r * std::sin(phi);
    m_kept = true;
    return r * std::cos(phi);
  }

  //! Uniform on the unit sphere
  Vec3 direction()
  {
    double phi = 2 * M_PI * uniform(), z = 2 * uniform() - 1, s = std::sqrt(1 - z * z);
    return {std::cos(phi) * s, std::sin(phi) * s, z};
  }

private:
  static std::uint64_t rotl(std::uint64_t x, int k) { return (x << k) | (x >> (64 - k)); }
  std::uint64_t next()
  {
    std::uint64_t result = rotl(m_state[0] + m_state[3], 23) + m_state[0], t = m_state[1] << 17;
    m_state[2] ^= m_state[0];  m_state[3] ^= m_state[1];  m_state[1] ^= m_state[2];  m_state[0] ^= m_state[3];
    m_state[2] ^= t;
    m_state[3] = rotl(m_state[3], 45);
    return result;
  }

  std::uint64_t m_state[4];
  double m_other = 0;
  bool m_kept = false;
};
