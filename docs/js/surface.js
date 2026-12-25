// The sphere and the torus, as far as the picture needs them. The same as engine/src/surface.cpp.

const { sqrt, atan, atan2, tan, cos, sin, hypot, PI, round, ceil, max, min } = Math;

export class Surface {
  /** ratio: R / r of the torus, or 0 for the sphere */
  constructor(ratio = 0) {
    this.tube = ratio ? 1 / ratio : 0;
    this.extent = 1 + this.tube;
    const minus = sqrt(1 - this.tube), plus = sqrt(1 + this.tube);
    this.pre = (2 * this.tube) / (minus * plus);
    this.inner = minus / plus;
    this.periods = [2 * PI, PI * this.pre];
  }

  get isTorus() { return this.tube > 0; }

  normal([x, y, z]) {
    const s = this.tube ? 1 - 1 / hypot(x, y) : 1, n = [x * s, y * s, z], l = hypot(...n) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  }

  project([x, y, z]) {
    if (!this.tube) { const l = hypot(x, y, z) || 1;  return [x / l, y / l, z / l]; }
    const rho = hypot(x, y) || 1e-300, out = rho - 1, l = hypot(out, z) || 1, R = (1 + (this.tube * out) / l) / rho;
    return [x * R, y * R, (this.tube * z) / l];
  }

  /** Distance from the surface, negative inside */
  distance([x, y, z]) { return this.tube ? hypot(hypot(x, y) - 1, z) - this.tube : hypot(x, y, z) - 1; }

  toPlane([x, y, z]) { return [atan2(y, x), this.pre * atan(tan(atan2(z, hypot(x, y) - 1) / 2) * this.inner)]; }
  fromPlane(u, v) {
    v -= this.periods[1] * round(v / this.periods[1]);
    const a = 2 * atan(tan(v / this.pre) / this.inner), R = 1 + this.tube * cos(a);
    return [R * cos(u), R * sin(u), this.tube * sin(a)];
  }

  /** The first point of the surface on a ray, as [point, how far along], or null */
  hit(from, dir) {
    const b = from[0] * dir[0] + from[1] * dir[1] + from[2] * dir[2], c = hypot(...from) ** 2 - this.extent ** 2, d = b * b - c;
    if (d < 0) return null;
    let t = max(0, -b - sqrt(d));
    const end = -b + sqrt(d), at = () => [from[0] + t * dir[0], from[1] + t * dir[1], from[2] + t * dir[2]];
    if (!this.tube) return [at(), t];
    for (let i = 0; i < 300 && t <= end; i++) {
      const step = this.distance(at());
      if (step < 1e-6) return [this.project(at()), t];
      t += step;
    }
    return null;
  }

  /** Is a point of the surface seen from the eye? A little clearance keeps particles at the edge. */
  sees(eye, p) {
    const d = [eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]], l = hypot(...d), n = this.normal(p);
    if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < -0.02 * l) return false;
    if (!this.tube) return true;
    const dir = d.map((x) => x / l), most = min(l, 2 * this.extent);
    for (let t = 0.05 * this.tube, i = 0; t < most && i < 100; i++) {
      const s = this.distance([p[0] + t * dir[0], p[1] + t * dir[1], p[2] + t * dir[2]]);
      if (s < -0.004) return false;
      t += max(0.02 * this.tube, s);
    }
    return true;
  }

  /** A function that gives the point of the surface with the weights (1 - s - t, s, t) between three points */
  between(a, b, c = b) {
    if (!this.tube) return (s, t) => { const q = 1 - s - t;  return this.project([q * a[0] + s * b[0] + t * c[0], q * a[1] + s * b[1] + t * c[1], q * a[2] + s * b[2] + t * c[2]]); };
    // On the torus in the plane without distortion, so that a line never cuts through the hole
    const A = this.toPlane(a), near = (p) => this.toPlane(p).map((x, k) => x - A[k] - this.periods[k] * round((x - A[k]) / this.periods[k])), B = near(b), C = near(c);
    return (s, t) => this.fromPlane(A[0] + s * B[0] + t * C[0], A[1] + s * B[1] + t * C[1]);
  }

  /** The surface as triangles for WebGL */
  mesh() {
    const across = this.tube ? 160 : 192, up = this.tube ? 80 : 96, positions = new Float32Array(3 * (across + 1) * (up + 1)), triangles = new Uint32Array(6 * across * up);
    for (let j = 0, k = 0; j <= up; j++) for (let i = 0; i <= across; i++, k += 3) {
      const u = (2 * PI * i) / across, v = ((this.tube ? 2 : 1) * PI * j) / up, R = this.tube ? 1 + this.tube * cos(v) : sin(v);
      positions.set([R * cos(u), R * sin(u), this.tube ? this.tube * sin(v) : cos(v)], k);
    }
    for (let j = 0, k = 0; j < up; j++) for (let i = 0; i < across; i++, k += 6) {
      const a = j * (across + 1) + i, b = a + across + 1;
      triangles.set([a, b, a + 1, a + 1, b, b + 1], k);
    }
    return { positions, triangles };
  }

  /** Points around it, to find out how large the picture is */
  outline() {
    const out = [], n = 24;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (2 * PI * i) / n, v = ((this.tube ? 2 : 1) * PI * j) / (this.tube ? n : n - 1), R = this.tube ? 1 + this.tube * cos(v) : sin(v);
      out.push(R * cos(u), R * sin(u), this.tube ? this.tube * sin(v) : cos(v));
    }
    return Float32Array.from(out);
  }
}

/** Into how many pieces a line of this length has to be cut to look round */
export const pieces = (length, most = 24) => max(1, min(most, ceil(length / 0.12)));
