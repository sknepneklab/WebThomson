/* This file is part of WebThomson, a C++ and WebAssembly version of the Thomson Applet by Cris Cecka and co-workers. */

#pragma once

#include <cmath>
#include <vector>

struct Vec3
{
  double x = 0, y = 0, z = 0;

  Vec3 operator+(const Vec3& b) const { return {x + b.x, y + b.y, z + b.z}; }
  Vec3 operator-(const Vec3& b) const { return {x - b.x, y - b.y, z - b.z}; }
  Vec3 operator*(double s) const { return {x * s, y * s, z * s}; }
  Vec3 operator-() const { return {-x, -y, -z}; }
  Vec3& operator+=(const Vec3& b) { x += b.x;  y += b.y;  z += b.z;  return *this; }
  Vec3& operator-=(const Vec3& b) { x -= b.x;  y -= b.y;  z -= b.z;  return *this; }
  Vec3& operator*=(double s) { x *= s;  y *= s;  z *= s;  return *this; }
};

inline double dot(const Vec3& a, const Vec3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline Vec3 cross(const Vec3& a, const Vec3& b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline double norm2(const Vec3& a) { return dot(a, a); }
inline double norm(const Vec3& a) { return std::sqrt(dot(a, a)); }
inline Vec3 unit(const Vec3& a) { return a * (1.0 / norm(a)); }

/** v turned by an angle around a unit vector */
inline Vec3 turned(const Vec3& v, const Vec3& axis, double angle)
{
  double c = std::cos(angle), s = std::sin(angle);
  return v * c + cross(axis, v) * s + axis * (dot(axis, v) * (1 - c));
}

using Points = std::vector<Vec3>;
