/* This file is part of WebThomson. After LatticeDisk.java of the Thomson Applet by Cris Cecka and Alan Middleton. The purpose is
 * the same, but the way to a regular cap is another one, see even(). */

#include "cap.hpp"

#include <algorithm>
#include <cmath>
#include <numeric>

namespace
{
  class Region
  {
  public:
    explicit Region(const Triangulation& triangulation) : t(triangulation), in(triangulation.size(), 0) {}

    const Triangulation& t;
    std::vector<char> in;
    std::vector<int> all, loop;

    bool add(int i)
    {
      if (!in[i]) { in[i] = 1;  all.push_back(i); }
      return t.degree(i) == 6;
    }

    /** All particles that this region encloses belong to it. */
    void fill_holes()
    {
      std::vector<int> part(t.size(), -1), stack;
      int parts = 0, largest = 0, most = -1;
      for (int i = 0; i < t.size(); i++)
      {
        if (in[i] || part[i] >= 0) continue;
        int many = 0;
        stack.assign(1, i);
        part[i] = parts;
        while (!stack.empty())
        {
          int k = stack.back();
          stack.pop_back();
          many++;
          for (int m = t.start[k]; m < t.start[k + 1]; m++) if (int j = t.neighbours[m]; !in[j] && part[j] < 0) { part[j] = parts;  stack.push_back(j); }
        }
        if (many > most) { most = many;  largest = parts; }
        parts++;
      }
      for (int i = 0; i < t.size(); i++) if (!in[i] && part[i] != largest) add(i);
    }

    /** Walk around the border with the region on the left. False if there is no simple border. */
    bool walk()
    {
      loop.clear();
      int first = -1;
      for (int i : all) if (inner(i) < t.degree(i)) { first = i;  break; }
      if (first < 0) return false;
      int at = first;
      do
      {
        loop.push_back(at);
        int z = t.degree(at), s = t.start[at], next = -1, arcs = 0;
        for (int k = 0; k < z; k++)
          if (!in[t.neighbours[s + k]] && in[t.neighbours[s + (k + 1) % z]]) { next = t.neighbours[s + (k + 1) % z];  arcs++; }
        if (arcs != 1 || loop.size() > all.size()) return false;
        at = next;
      } while (at != first);
      return true;
    }

    int inner(int i) const { int n = 0;  for (int m = t.start[i]; m < t.start[i + 1]; m++) n += in[t.neighbours[m]];  return n; }

    /** Fill all dents: a border particle with five of its neighbours inside. False if another defect is in the way. */
    bool fill_dents()
    {
      for (bool more = true; more;)
      {
        more = false;
        if (!walk()) return false;
        for (int i : loop)
          if (inner(i) == 5)
            for (int m = t.start[i]; m < t.start[i + 1]; m++) if (!in[t.neighbours[m]]) { more = true;  if (!add(t.neighbours[m])) return false; }
      }
      return true;
    }

    /** Positions of the corners in the border. False if it is not a polygon with angles of 120 degrees. */
    bool corners(std::vector<int>& out) const
    {
      out.clear();
      for (std::size_t k = 0; k < loop.size(); k++)
      {
        int n = inner(loop[k]);
        if (n == 3) out.push_back(static_cast<int>(k));
        else if (n != 4) return false;
      }
      return true;
    }

    /** Move a side outwards by one row: it gets shorter by one, and the sides next to it longer by one. */
    bool grow(int from, int length)
    {
      std::vector<int> row;
      int L = static_cast<int>(loop.size());
      for (int k = 0; k < length; k++)
      {
        int a = loop[(from + k) % L], b = loop[(from + k + 1) % L];
        for (int m = t.start[a]; m < t.start[a + 1]; m++)
        {
          int j = t.neighbours[m];
          if (in[j] || std::find(&t.neighbours[t.start[b]], &t.neighbours[0] + t.start[b + 1], j) == &t.neighbours[0] + t.start[b + 1]) continue;
          row.push_back(j);
        }
      }
      if (static_cast<int>(row.size()) != length) return false;
      bool good = true;
      for (int j : row) good = add(j) && good;
      return good && walk();
    }
  };

  /** Move sides outwards until all of them are equally long. If side i moves x_i times, its length changes by x_(i-1) - x_i + x_(i+1).
   *  With five or seven sides there is always exactly one solution for any final length; with other numbers there may be none,
   *  because of the Burgers vector of the scar. */
  bool even(Region& r, int sides)
  {
    std::vector<int> at;
    if (!r.corners(at) || static_cast<int>(at.size()) != sides) return false;
    int around = static_cast<int>(r.loop.size());
    std::vector<int> length(sides);
    for (int i = 0; i < sides; i++) length[i] = (at[(i + 1) % sides] - at[i] + around) % around;
    // Solve for a final length of 0 by Fourier sums. Adding l to all numbers then gives a final length of l.
    std::vector<int> moves(sides);
    int least = 0;
    for (int i = 0; i < sides; i++)
    {
      double x = 0;
      for (int k = 0; k < sides; k++)
      {
        double lambda = 2 * std::cos(2 * M_PI * k / sides) - 1;
        if (std::abs(lambda) < 1e-9) return false;
        for (int j = 0; j < sides; j++) x -= length[j] * std::cos(2 * M_PI * k * (i - j) / sides) / (lambda * sides);
      }
      moves[i] = static_cast<int>(std::lround(x));
      if (std::abs(x - moves[i]) > 1e-6) return false;
      least = std::min(least, moves[i]);
    }
    for (int& m : moves) m -= least;
    // Corners are found again after every move. The first corner of a side stays next to where it was, so follow it by its place around the border.
    for (int left = std::accumulate(moves.begin(), moves.end(), 0); left > 0; left--)
    {
      int side = -1;
      for (int i = 0; i < sides; i++) if (moves[i] > 0 && (side < 0 || length[i] > length[side])) side = i;
      if (length[side] < 2) return false;
      int before = r.loop[at[(side + sides - 1) % sides]];                       // a corner that does not move
      if (sides < 3 || !r.grow(at[side], length[side])) return false;
      std::vector<int> now;
      if (!r.corners(now) || static_cast<int>(now.size()) != sides) return false;
      int shift = -1;
      for (int i = 0; i < sides; i++) if (r.loop[now[i]] == before) shift = i;
      if (shift < 0) return false;
      for (int i = 0; i < sides; i++) at[(side + sides - 1 + i) % sides] = now[(shift + i) % sides];
      around = static_cast<int>(r.loop.size());
      for (int i = 0; i < sides; i++) length[i] = (at[(i + 1) % sides] - at[i] + around) % around;
      moves[side]--;
    }
    return std::all_of(length.begin(), length.end(), [&](int l) { return l == length[0]; });
  }
}

Cap cap_around(const Triangulation& t, int start)
{
  Cap cap;
  if (!t.complete || start < 0 || start >= t.size()) return cap;
  if (t.degree(start) == 6)
    for (int m = t.start[start]; m < t.start[start + 1]; m++) if (t.degree(t.neighbours[m]) != 6) { start = t.neighbours[m];  break; }
  if (t.degree(start) == 6) return cap;

  // The scar and the particles with six neighbours around it
  Region region(t);
  region.add(start);
  for (std::size_t k = 0; k < region.all.size(); k++)
  {
    int i = region.all[k];
    if (t.degree(i) == 6) continue;
    for (int m = t.start[i]; m < t.start[i + 1]; m++) region.add(t.neighbours[m]);
  }
  region.fill_holes();
  int charge = 0;
  for (int i : region.all) charge += 6 - t.degree(i);
  cap.sides = 6 - charge;
  if (!region.walk()) return cap;
  std::vector<int> all = region.all, loop = region.loop;
  if (cap.sides >= 3 && cap.sides != 6 && region.fill_dents() && even(region, cap.sides)) cap.regular = true;
  else { region.all = all;  region.loop = loop; }
  std::vector<char> edge(t.size(), 0);
  for (int i : region.loop) edge[i] = 1;
  for (int i : region.all) if (!edge[i]) cap.inside.push_back(i);
  cap.border = region.loop;
  return cap;
}
