// Draws particles, lines and surfaces with WebGL 2.
//
// Particles are not made of triangles. Each one is a square that faces the viewer, and the fragment shader finds where
// the ray through a pixel meets the ball. This also gives the right depth where balls overlap.

// Shared by all vertex shaders. depth: how a distance becomes a depth; eye: distance of the eye, or 0 without perspective.
const VIEW = `#version 300 es
precision highp float;
uniform mat3 axes; uniform vec3 target; uniform vec2 zoom, depth, size; uniform float eye;
vec3 toView(vec3 p) { return axes * (p - target); }
float nearness(vec3 v) { return eye > 0.0 ? 1.0 - v.z / eye : 1.0; }
vec4 project(vec3 v) { float w = nearness(v); return vec4(v.xy * zoom, eye > 0.0 ? depth.x * w + depth.y : depth.y - depth.x * v.z, w); }
vec3 towards(vec3 v) { return eye > 0.0 ? normalize(vec3(0.0, 0.0, eye) - v) : vec3(0.0, 0.0, 1.0); }
const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);
`;
// Shared by all fragment shaders. fog: how strong, and the distance over which it grows.
const LIGHT = `#version 300 es
precision highp float;
uniform vec3 paper; uniform vec2 fog; uniform vec2 depth; uniform float eye; uniform bool smoothEdges;
out vec4 result;
float depthOf(vec3 v) { return 0.5 + 0.5 * (eye > 0.0 ? depth.x + depth.y / (1.0 - v.z / eye) : depth.y - depth.x * v.z); }
vec3 distant(vec3 colour, float z) { return mix(colour, paper, fog.x * clamp(-z / fog.y, 0.0, 1.0)); }
vec3 shade(vec3 colour, vec3 n) {
  const vec3 lamp = vec3(-0.322, 0.507, 0.799);
  float light = 0.5 + 0.5 * dot(n, lamp), shine = pow(max(0.0, 2.0 * dot(n, lamp) * n.z - lamp.z), 24.0);
  return colour * mix(0.42, 1.08, light) + 0.16 * shine;
}
void put(vec3 colour, float cover, float opacity) {
  if (!smoothEdges) cover = step(0.5, cover);
  if (cover <= 0.0) discard;
  result = opacity < 1.0 ? vec4(colour, 1.0) * cover * opacity : vec4(colour, cover);
}
`;

const BALL_VERTEX = `${VIEW}
in vec2 corner; in vec4 ball; in vec4 colour;
flat out vec4 v_ball; flat out vec4 v_colour; out vec3 v_at;
void main() {
  vec3 c = toView(ball.xyz); float r = ball.w, s = r;
  vec3 right = vec3(1.0, 0.0, 0.0), up = vec3(0.0, 1.0, 0.0);
  if (eye > 0.0) {
    vec3 from = vec3(0.0, 0.0, eye) - c; float l = length(from);
    if (from.z < 0.02 * eye || l < 1.05 * r) { gl_Position = NOWHERE; return; }
    from /= l;
    right = normalize(cross(vec3(0.0, 1.0, 0.0), from)); up = cross(from, right);
    s = r * l / sqrt(l * l - r * r);
  }
  s += 3.0 * nearness(c) / (zoom.y * size.y);          // one and a half pixels more, for smooth edges
  v_at = c + s * (corner.x * right + corner.y * up);
  v_ball = vec4(c, r); v_colour = colour;
  gl_Position = project(v_at);
}`;
const BALL_FRAGMENT = `${LIGHT}
flat in vec4 v_ball; flat in vec4 v_colour; in vec3 v_at;
void main() {
  vec3 dir = eye > 0.0 ? normalize(v_at - vec3(0.0, 0.0, eye)) : vec3(0.0, 0.0, -1.0);
  vec3 from = v_at - v_ball.xyz; from -= dot(from, dir) * dir;        // where the ray is closest to the centre
  float r = v_ball.w, h = length(from), cover = clamp((r - h) / max(1e-6, fwidth(h)) + 0.5, 0.0, 1.0);
  if (cover <= 0.0) discard;
  vec3 out_ = from - sqrt(max(0.0, r * r - h * h)) * dir, n = out_ / max(r, h);
  vec3 colour = v_colour.rgb;
  colour = shade(colour, n) * (1.0 - 0.3 * smoothstep(0.8, 1.0, h / r));
  vec3 v = v_ball.xyz + out_;
  gl_FragDepth = depthOf(v);
  put(distant(colour, v.z), cover, v_colour.a);
}`;

// A line between two points with a width in pixels
const LINE_VERTEX = `${VIEW}
in vec2 corner; in vec3 a, b; in vec4 colour; uniform float width, lift;
out vec2 v_line; flat out vec2 v_shape; flat out vec4 v_colour; out vec3 v_at;
void main() {
  vec3 p = toView(a), q = toView(b); p += lift * towards(p); q += lift * towards(q);
  if (nearness(p) < 0.02 || nearness(q) < 0.02) { gl_Position = NOWHERE; return; }
  vec4 A = project(p), B = project(q);
  vec2 s = 0.5 * size * A.xy / A.w, e = 0.5 * size * B.xy / B.w, along = e - s; float len = length(along);
  along = len > 1e-4 ? along / len : vec2(1.0, 0.0);
  float reach = 0.5 * width + 1.0; bool end = corner.x > 0.0;
  v_line = vec2(corner.x * (0.5 * len + reach), corner.y * reach);
  vec2 at = 0.5 * (s + e) + v_line.x * along + v_line.y * vec2(-along.y, along.x);
  vec4 P = end ? B : A;
  gl_Position = vec4(2.0 * at / size * P.w, P.z, P.w);
  v_shape = vec2(0.5 * len, 0.5 * width); v_colour = colour; v_at = end ? q : p;
}`;
const LINE_FRAGMENT = `${LIGHT}
in vec2 v_line; flat in vec2 v_shape; flat in vec4 v_colour; in vec3 v_at;
void main() {
  float d = length(vec2(max(abs(v_line.x) - v_shape.x, 0.0), v_line.y)) - v_shape.y;
  put(mix(paper, distant(v_colour.rgb, v_at.z), v_colour.a), clamp(0.5 - d, 0.0, 1.0), 1.0);
}`;

// The surface itself, or triangles on it, each corner with a colour. tube: radius of the tube of the torus, or 0 for the sphere
const SKIN_VERTEX = `${VIEW}
in vec3 position; in vec4 colour; uniform float tube;
out vec3 v_at, v_place; out vec4 v_colour;
void main() {
  v_place = position; v_at = toView(position); v_colour = colour;
  gl_Position = project(v_at);
}`;
const SKIN_FRAGMENT = `${LIGHT}
in vec3 v_at, v_place; in vec4 v_colour; uniform float tube, opacity; uniform mat3 axes;
void main() {
  vec3 p = v_place; if (tube > 0.0) p.xy *= 1.0 - 1.0 / max(1e-4, length(p.xy));
  vec3 front = eye > 0.0 ? normalize(vec3(0.0, 0.0, eye) - v_at) : vec3(0.0, 0.0, 1.0), n = normalize(axes * p);
  float facing = dot(n, front); n = facing < 0.0 ? -n : n; facing = abs(facing);
  float a = opacity >= 0.99 ? 1.0 : min(1.0, opacity * (1.0 + 1.2 * pow(1.0 - facing, 2.0)));
  result = vec4(distant(shade(v_colour.rgb, n) - 0.08 * pow(1.0 - facing, 3.0), v_at.z), 1.0) * a;
}`;

const SHARED = ['axes', 'target', 'zoom', 'depth', 'size', 'eye', 'paper', 'fog', 'smoothEdges'];
const CORNERS = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);

export class Painter {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('This page needs WebGL 2, which this browser does not offer.');
    this.gl = gl;
    this.#prepare();
    canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
      this.#prepare();
      this.onrestore?.();
    });
  }

  #prepare() {
    const gl = this.gl;
    this.samples = gl.getParameter(gl.SAMPLES);
    const instanced = (vertex, fragment, uniforms, attributes) => {
      const part = this.#program(vertex, fragment, uniforms);
      part.vao = gl.createVertexArray();
      gl.bindVertexArray(part.vao);
      this.#attribute(part, 'corner', 2, gl.FLOAT, 0);
      gl.bufferData(gl.ARRAY_BUFFER, CORNERS, gl.STATIC_DRAW);
      part.buffers = attributes.map(([name, size, bytes]) => this.#attribute(part, name, size, bytes ? gl.UNSIGNED_BYTE : gl.FLOAT, 1));
      return part;
    };
    this.balls = instanced(BALL_VERTEX, BALL_FRAGMENT, [], [['ball', 4], ['colour', 4, true]]);
    this.lines = instanced(LINE_VERTEX, LINE_FRAGMENT, ['width', 'lift'], [['a', 3], ['b', 3], ['colour', 4, true]]);
    this.skin = this.#program(SKIN_VERTEX, SKIN_FRAGMENT, ['tube', 'opacity']);
    this.skin.pieces = Object.fromEntries(['surface', 'faces'].map((name) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const piece = { vao, count: 0, position: this.#attribute(this.skin, 'position', 3, gl.FLOAT, 0), triangles: gl.createBuffer() };
      piece.colour = this.#attribute(this.skin, 'colour', 4, gl.UNSIGNED_BYTE, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, piece.triangles);
      return [name, piece];
    }));
    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  #attribute(part, name, size, type, divisor) {
    const gl = this.gl, buffer = gl.createBuffer(), at = gl.getAttribLocation(part.program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (at < 0) return buffer;
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, type, type === gl.UNSIGNED_BYTE, 0, 0);
    gl.vertexAttribDivisor(at, divisor);
    return buffer;
  }

  #program(vertex, fragment, uniforms) {
    const gl = this.gl, program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program));
    return { program, at: Object.fromEntries([...SHARED, ...uniforms].map((name) => [name, gl.getUniformLocation(program, name)])) };
  }

  /** Triangles for the surface or for the coloured faces on it: { positions, colours, triangles } */
  setSkin(name, { positions, colours, triangles }) {
    const gl = this.gl, piece = this.skin.pieces[name], usage = name === 'faces' ? gl.STREAM_DRAW : gl.STATIC_DRAW;
    gl.bindVertexArray(piece.vao);
    for (const [buffer, data] of [[piece.position, positions], [piece.colour, colours]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    }
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, usage);
    gl.bindVertexArray(null);
    piece.count = triangles.length;
  }

  /** Clear the picture and set what is the same for all parts. reach: distance from the target within which everything lies. */
  begin({ camera, paper, fog, reach }) {
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height;
    gl.viewport(0, 0, w, h);
    gl.clearColor(...paper, 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const eye = camera.perspective ? camera.distance : 0, near = eye ? Math.max(-reach, -0.98 * eye) : -reach, far = reach;
    let depth = [2 / (far - near), -(far + near) / (far - near)];
    if (eye) {                                            // depth = A + B / w has to be -1 at the near end and 1 at the far end
      const wn = 1 + near / eye, wf = 1 + far / eye, b = 2 / (1 / wf - 1 / wn);
      depth = [-1 - b / wn, b];
    }
    const a = camera.axes;
    this.common = {
      axes: new Float32Array([a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]]), target: camera.target, eye, depth, paper, fog, size: [w, h],
      zoom: [(2 * camera.scale) / camera.width, (2 * camera.scale) / camera.height],
    };
  }

  #use(part) {
    const gl = this.gl, c = this.common, at = part.at;
    gl.useProgram(part.program);
    if (part.vao) gl.bindVertexArray(part.vao);
    gl.uniformMatrix3fv(at.axes, false, c.axes);
    gl.uniform3fv(at.target, c.target);
    gl.uniform2fv(at.zoom, c.zoom);
    gl.uniform2fv(at.depth, c.depth);
    gl.uniform2fv(at.size, c.size);
    gl.uniform1f(at.eye, c.eye);
    gl.uniform3fv(at.paper, c.paper);
    gl.uniform2fv(at.fog, c.fog);
    gl.uniform1i(at.smoothEdges, this.samples > 1 ? 1 : 0);
  }

  /** Draw n copies of a part. */
  #instances(part, data, n) {
    if (!n) return;
    const gl = this.gl;
    data.forEach((array, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, part.buffers[i]);
      gl.bufferData(gl.ARRAY_BUFFER, array, gl.STREAM_DRAW);
    });
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }

  drawBalls({ ball, colour, n }) {
    this.#use(this.balls);
    this.#instances(this.balls, [ball.subarray(0, 4 * n), colour.subarray(0, n)], n);
  }

  drawLines({ a, b, colour, n }, { width, lift = 0 }) {
    this.#use(this.lines);
    this.gl.uniform1f(this.lines.at.width, width);
    this.gl.uniform1f(this.lines.at.lift, lift);
    this.#instances(this.lines, [a.subarray(0, 3 * n), b.subarray(0, 3 * n), colour.subarray(0, n)], n);
  }

  drawSkin(name, { tube, opacity }) {
    const gl = this.gl, at = this.skin.at, piece = this.skin.pieces[name], solid = opacity >= 0.99;
    if (!piece.count || opacity <= 0) return;
    this.#use(this.skin);
    gl.bindVertexArray(piece.vao);
    gl.uniform1f(at.tube, tube);
    gl.uniform1f(at.opacity, opacity);
    if (!solid) gl.enable(gl.BLEND);
    gl.depthMask(solid);
    gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_INT, 0);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}
