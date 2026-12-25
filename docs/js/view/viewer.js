// The picture: two canvases on top of each other, and the pointer.
//
// WebGL draws everything that has a place in space. A 2D canvas above it holds labels, the selection and whatever the
// current tool wants to show.

import { Surface, pieces } from '../surface.js';
import { Camera, VIEWS } from './camera.js';
import { ColourScale, QUANTITIES, defectColours, kindOf, pack } from './colour.js';
import { Painter } from './gl.js';

const MOST_LABELS = 3000;
const TOOLBAR = 46;                 // pixels at the right that the tools cover
const LIFT = 0.004;                 // lines lie this much above the surface
const TURN = 2 * Math.PI;

const MOST_PIECES = 60000;         // triangles that colour the surface

export class Viewer {
  constructor(stage, app) {
    this.stage = stage;
    this.app = app;
    this.base = stage.querySelector('#particleCanvas');
    this.over = stage.querySelector('#overlayCanvas');
    this.ink = this.over.getContext('2d');
    this.painter = new Painter(this.base);
    this.camera = new Camera();
    this.scales = { balls: new ColourScale(), skin: new ColourScale() };
    this.balls = { n: 0 };
    this.lines = { n: 0 };
    this.dual = { n: 0 };
    this.N = 0;
    this.pointer = null;
    this.fresh = false;
    this.stale = true;                                 // colours and lines have to be found again
    this.fps = NaN;
    this.painter.onrestore = () => {
      this.surfaceFor = null;
      this.recolour();
    };
    this.readTheme();
    new ResizeObserver(() => this.#resize()).observe(stage);
    this.#listen();
  }

  // ------------------------------------------------------------ appearance

  readTheme() {
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const css = getComputedStyle(document.documentElement);
    const read = (name) => {
      probe.fillStyle = '#000';
      probe.fillStyle = css.getPropertyValue(name).trim();
      probe.fillRect(0, 0, 1, 1);
      return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const { background } = this.app.scene.view, text = (rgb, a = 1) => `rgba(${rgb.join(', ')}, ${a})`;
    let [paper, ink] = ['--paper', '--fg-1'].map(read);
    const [ember, plain, skin] = ['--ember', '--particle-1', '--surface-tint'].map(read);
    if (background !== 'paper') [paper, ink] = background === 'white' ? [[255, 255, 255], [26, 31, 46]] : [[0, 0, 0], [238, 238, 232]];
    this.dark = paper[0] + paper[1] + paper[2] < 380;
    const mix = (a, b, f) => a.map((v, k) => Math.round(v + f * (b[k] - v)));
    this.theme = {
      paperParts: paper.map((v) => v / 255), plain: pack(...plain), skin: pack(...skin),
      line: pack(...mix(skin, ink, this.dark ? 0.38 : 0.45)), bold: pack(...mix(skin, ink, 0.85)), dual: pack(...mix(skin, ember, 0.75)),
      balls: defectColours(this.dark), faces: defectColours(this.dark, true),
      ink: (a) => text(ink, a), ember: (a) => text(ember, a), paper: (a) => text(paper, a),
    };
    this.themeFor = background;
    this.surfaceFor = null;
    this.recolour();
  }

  recolour() {
    this.stale = true;
    this.invalidate();
  }

  #setSize() {
    for (const canvas of [this.base, this.over]) {
      canvas.width = Math.max(1, Math.round(this.camera.width * this.ratio));
      canvas.height = Math.max(1, Math.round(this.camera.height * this.ratio));
    }
  }

  #resize() {
    const { width, height } = this.stage.getBoundingClientRect(), zoom = this.camera.scale / this.camera.fitted;
    this.ratio = Math.min(3, window.devicePixelRatio || 1);
    this.camera.resize(width, height);
    this.#setSize();
    if (this.surface && (this.camera.following || !(zoom > 0))) this.fit();
    this.#draw();                                  // at once: changing the size has emptied the canvases
  }

  fit() {
    if (!this.surface) return;
    const { camera } = this, fit = (covered) => { camera.fit(this.outline, 0.05, covered); return camera.scale; };
    const beside = { right: TOOLBAR }, above = { right: TOOLBAR, bottom: 0 }, card = this.card?.getBoundingClientRect();
    if (card?.width > 0) {                            // a card lies on the picture: next to it or above it, wherever there is more room
      const stage = this.over.getBoundingClientRect(), atRight = stage.right - card.right < 60;
      beside.right = atRight ? stage.right - card.left : 0.9 * stage.width;
      above.bottom = stage.bottom - card.top;
    }
    if (fit(above) < fit(beside)) fit(beside);
    else fit(above);
    this.invalidate();
    this.app.emit('view');
  }

  /** Look from a certain side: 'top', 'front', 'side' or 'slanted'. */
  lookFrom(name) {
    this.camera.axes = [...VIEWS[name]];
    this.fit();
  }

  /** Look straight at a point of the surface. */
  lookAt(p) {
    const back = this.surface.normal(p), help = Math.abs(back[2]) < 0.95 ? [0, 0, 1] : [0, 1, 0];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const right = cross(help, back), l = Math.hypot(...right), side = right.map((x) => x / l);
    this.camera.axes = [...side, ...cross(back, side), ...back];
    this.invalidate();
  }

  /** Tell which card covers a part of the picture. */
  cover(card) {
    this.card = card;
    if (this.camera.following) this.fit();
  }

  // ---------------------------------------------------------------- frames

  show(frame) {
    const { surface: kind, ratio } = this.app.scene.system, tube = kind === 'torus' ? ratio : 0;
    if (frame.system !== this.frame?.system) Object.values(this.scales).forEach((s) => s.reset());
    this.frame = frame;
    this.positions = frame.positions;
    this.N = frame.status.N;
    if (this.shape !== tube) {
      const other = !this.surface || this.surface.isTorus !== tube > 0;
      this.shape = tube;
      this.surface = new Surface(tube);
      this.outline = this.surface.outline();
      this.surfaceFor = null;
      if (other) this.camera.axes = [...VIEWS.slanted];
      if (other || this.camera.following) this.fit();
    }
    this.fresh = true;
    this.recolour();
  }

  invalidate() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame((now) => {
      this.waiting = false;
      if (this.app.scene.view.spin && this.frame) {
        this.camera.spin(-0.35 * Math.min(0.1, (now - (this.spunAt ?? now)) / 1000));
        this.spunAt = now;
      } else this.spunAt = undefined;
      this.#draw();
      if (this.spunAt !== undefined) this.invalidate();
      if (!this.fresh) return;
      this.fresh = false;
      if (this.lastFrame) {
        const fps = 1000 / Math.max(1, now - this.lastFrame);
        this.fps = Number.isFinite(this.fps) ? 0.9 * this.fps + 0.1 * fps : fps;
      }
      this.lastFrame = now;
      this.app.emit('drawn');
    });
  }

  // ------------------------------------------------------- colours and parts

  degree(i) { const { start } = this.frame.mesh; return start[i + 1] - start[i]; }

  /** One colour per particle for the balls or the skin, or null for a plain colour */
  #colours(name, part) {
    const quantity = QUANTITIES[name], scale = this.scales[part], { N, frame, theme } = this;
    if (!quantity || (quantity.kinds ? !frame.mesh.complete : !frame.values[name])) {
      scale.reset();
      return null;
    }
    const values = frame.values[name], kinds = theme[part === 'skin' ? 'faces' : 'balls'];
    scale.adapt(values ?? [], quantity, this.app.scene.view.map, this.dark);
    return Uint32Array.from({ length: N }, (_, i) => (quantity.kinds ? kinds[kindOf(this.degree(i))] : scale.colour(values[i])));
  }

  /** Everything that depends on the particles and not on where they are seen from */
  #prepare() {
    const { view } = this.app.scene, { N, frame: { mesh, status }, positions: p, theme, surface } = this;
    if (this.themeFor !== view.background) this.readTheme();
    this.stale = false;
    if (!this.surfaceFor) {
      const { positions, triangles } = surface.mesh();
      this.painter.setSkin('surface', { positions, triangles, colours: new Uint32Array(positions.length / 3).fill(theme.skin) });
      this.surfaceFor = surface;
    }

    // Balls
    const colours = this.#colours(view.colour, 'balls'), kinds = view.colour === 'neighbours' && mesh.complete, usual = 0.3 * Math.min(0.4, status.spacing) * view.size;
    if (!(this.radii?.length === N)) {
      this.radii = new Float32Array(N);
      this.balls = { ball: new Float32Array(4 * N), colour: new Uint32Array(N), n: N };
    }
    const { ball, colour } = this.balls, six = { small: 0.45, full: 1, none: 0 }[view.sixes];
    for (let i = 0; i < N; i++) {
      this.radii[i] = usual * (kinds && this.degree(i) === 6 ? six : 1);
      ball[4 * i] = p[3 * i];
      ball[4 * i + 1] = p[3 * i + 1];
      ball[4 * i + 2] = p[3 * i + 2];
      ball[4 * i + 3] = this.radii[i];
      colour[i] = colours ? colours[i] : theme.plain;
    }

    this.#lines(view, mesh);
    const skin = this.#colours(view.skin, 'skin');
    this.faced = !!skin && mesh.triangles.length > 0;
    if (this.faced) this.painter.setSkin('faces', view.cells === 'cells' ? this.#cells(mesh, skin) : this.#triangles(mesh, skin));
  }

  #point(list, i) { return [list[3 * i], list[3 * i + 1], list[3 * i + 2]]; }

  /** Edges of the triangulation and of its dual. Long ones are bent in pieces, so that they stay on the surface. */
  #lines(view, mesh) {
    const { positions: p, theme, surface } = this, count = mesh.triangles.length;
    const line = (part, list, i, j, colour) => {
      const dx = list[3 * i] - list[3 * j], dy = list[3 * i + 1] - list[3 * j + 1], dz = list[3 * i + 2] - list[3 * j + 2], k = pieces(Math.hypot(dx, dy, dz));
      while (3 * (part.n + k) > (part.a?.length ?? 0)) {
        const size = Math.max(1024, 2 * (part.colour?.length ?? 0)), grown = { a: new Float32Array(3 * size), b: new Float32Array(3 * size), colour: new Uint32Array(size) };
        for (const key of ['a', 'b', 'colour']) if (part[key]) grown[key].set(part[key]);
        Object.assign(part, grown);
      }
      const at = k > 1 ? surface.between(this.#point(list, i), this.#point(list, j)) : null;
      let from = at && at(0, 0);
      for (let s = 0; s < k; s++) {
        const m = part.n++;
        if (at) {
          const to = at((s + 1) / k, 0);
          part.a.set(from, 3 * m);
          part.b.set(to, 3 * m);
          from = to;
        } else for (let c = 0; c < 3; c++) {
          part.a[3 * m + c] = list[3 * i + c];
          part.b[3 * m + c] = list[3 * j + c];
        }
        part.colour[m] = colour;
      }
    };
    this.lines.n = this.dual.n = 0;
    if (view.mesh) for (let e = 0; e < count; e++) {
      const i = mesh.triangles[e], j = mesh.triangles[e % 3 === 2 ? e - 2 : e + 1];
      if (i < j) line(this.lines, p, i, j, mesh.complete && this.degree(i) !== 6 && this.degree(j) !== 6 ? theme.bold : theme.line);      // edges inside scars stand out
    }
    if (view.dual) for (let i = 0; i < this.N; i++) {
      const first = mesh.start[i], last = mesh.start[i + 1];
      for (let k = first; k < last; k++) if (mesh.neighbours[k] > i) line(this.dual, mesh.centres, mesh.faces[k > first ? k - 1 : last - 1], mesh.faces[k], theme.dual);
    }
  }

  /** Triangles on the surface with a colour at each corner. Large ones are cut in pieces, so that they are round. All are cut in
   *  the same way: otherwise there would be gaps between neighbours. */
  #patches(count, corners, coloursOf) {
    const { surface } = this, all = Array.from({ length: count }, (_, f) => corners(f));
    const far = all.reduce((most, c) => Math.max(most, ...[[0, 1], [1, 2], [2, 0]].map(([a, b]) => Math.hypot(c[a][0] - c[b][0], c[a][1] - c[b][1], c[a][2] - c[b][2]))), 0);
    const m = Math.max(1, Math.min(pieces(far, 20), Math.floor(Math.sqrt(MOST_PIECES / count)))), size = (count * (m + 1) * (m + 2)) / 2, inside = count * m * m;
    const positions = new Float32Array(3 * size), colours = new Uint32Array(size), triangles = new Uint32Array(3 * inside);
    let v = 0, t = 0;
    for (let f = 0; f < count; f++) {
      const c = all[f], [a, b, d] = coloursOf(f), at = m > 1 ? surface.between(...c) : null, first = v;
      const blend = (s, u) => {
        if (a === b && b === d) return a;
        const q = 1 - s - u, part = (k) => Math.round(q * ((a >> k) & 255) + s * ((b >> k) & 255) + u * ((d >> k) & 255));
        return pack(part(0), part(8), part(16));
      };
      if (!at) for (let k = 0; k < 3; k++) {
        positions.set(c[k], 3 * v);
        colours[v++] = [a, b, d][k];
      }
      else for (let j = 0; j <= m; j++) for (let i = 0; i <= m - j; i++) {
        positions.set(at(i / m, j / m), 3 * v);
        colours[v++] = blend(i / m, j / m);
      }
      for (let j = 0, row = first; j < m; row += m - j + 1, j++) for (let i = 0; i < m - j; i++) {
        const above = row + m - j + 1;
        triangles.set([row + i, row + i + 1, above + i], t);
        t += 3;
        if (i < m - j - 1) {
          triangles.set([row + i + 1, above + i + 1, above + i], t);
          t += 3;
        }
      }
    }
    return { positions, colours, triangles };
  }

  #triangles(mesh, colours) {
    const { positions: p } = this, t = mesh.triangles;
    return this.#patches(t.length / 3, (f) => [0, 1, 2].map((k) => this.#point(p, t[3 * f + k])), (f) => [0, 1, 2].map((k) => colours[t[3 * f + k]]));
  }

  /** The cell of a particle is the part of the surface that is closer to it than to any other. */
  #cells(mesh, colours) {
    const { positions: p, N } = this, owner = new Uint32Array(mesh.faces.length);
    for (let i = 0; i < N; i++) owner.fill(i, mesh.start[i], mesh.start[i + 1]);
    return this.#patches(owner.length, (k) => {
      const i = owner[k], next = k + 1 < mesh.start[i + 1] ? k + 1 : mesh.start[i];
      return [this.#point(p, i), this.#point(mesh.centres, mesh.faces[k]), this.#point(mesh.centres, mesh.faces[next])];
    }, (k) => [colours[owner[k]], colours[owner[k]], colours[owner[k]]]);
  }

  // --------------------------------------------------------------- drawing

  #draw() {
    const { ink, camera, painter } = this;
    if (!this.ratio) return;
    ink.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ink.clearRect(0, 0, camera.width, camera.height);
    if (!this.frame) {
      painter.begin({ camera, paper: this.theme.paperParts, fog: [0, 1], reach: 1 });
      return;
    }
    const { view } = this.app.scene, { surface } = this;
    if (this.stale) this.#prepare();
    this.eye = camera.eye;
    painter.begin({ camera, paper: this.theme.paperParts, fog: [0.85 * view.fog, surface.extent], reach: surface.extent + Math.hypot(...camera.target) + 0.5 });
    if (this.balls.n) painter.drawBalls(this.balls);
    if (this.lines.n) painter.drawLines(this.lines, { width: 1.3 * this.ratio, lift: LIFT });
    if (this.dual.n) painter.drawLines(this.dual, { width: 1.6 * this.ratio, lift: LIFT });
    painter.drawSkin(this.faced ? 'faces' : 'surface', { tube: surface.tube, opacity: view.surface });
    this.#drawAxes();
    this.#drawChosen();
    this.app.paint(ink, this);
    this.app.emit('coloured');
  }

  /** Small arrows for the three directions, in a corner of the picture */
  #drawAxes() {
    const { ink, camera } = this, a = camera.axes, x = 44, y = camera.height - 44, long = 26;
    ink.save();
    ink.font = `600 11px ${getComputedStyle(document.documentElement).getPropertyValue('--font-sans')}`;
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.lineCap = 'round';
    ink.lineWidth = 1.8;
    [0, 1, 2].map((k) => ({ name: 'xyz'[k], dx: a[k], dy: -a[3 + k], near: a[6 + k] })).sort((p, q) => p.near - q.near).forEach(({ name, dx, dy, near }) => {
      ink.strokeStyle = ink.fillStyle = this.theme.ink(0.6 + 0.4 * near);
      ink.beginPath();
      ink.moveTo(x, y);
      ink.lineTo(x + long * dx, y + long * dy);
      ink.stroke();
      ink.fillText(name, x + (long + 9) * dx, y + (long + 9) * dy);
    });
    ink.restore();
  }

  get solid() { return this.app.scene.view.surface >= 0.99; }

  /** Where a particle is on the screen: { x, y, r, front }, or null if nothing of it can be seen */
  place(i) {
    const p = this.#point(this.positions, i), [x, y, , s] = this.camera.toScreen(...p);
    if (!(s > 0)) return null;
    const front = this.surface.sees(this.eye, p);
    return front || !this.solid ? { x, y, r: (this.radii[i] || 0) * s, front } : null;
  }

  /** Rings around selected particles, the border of a scar, and labels */
  #drawChosen() {
    const { ink, theme } = this, { labels } = this.app.scene.view, { selection, cap } = this.app;
    ink.save();
    if (cap && cap.border.length > 2 && cap.border.every((i) => i < this.N)) {
      ink.strokeStyle = theme.ember(0.95);
      ink.lineWidth = 2.6;
      ink.lineJoin = 'round';
      ink.beginPath();
      cap.border.forEach((i, k) => {
        const a = this.place(i), b = this.place(cap.border[(k + 1) % cap.border.length]);
        if (!a?.front || !b?.front) return;
        ink.moveTo(a.x, a.y);
        ink.lineTo(b.x, b.y);
      });
      ink.stroke();
    }
    ink.lineWidth = 2.2;
    for (const i of selection) {
      if (cap && selection.size > 1) break;                // the border says it all
      const at = i < this.N && this.place(i);
      if (!at) continue;
      ink.strokeStyle = theme.ember(at.front ? 1 : 0.45);
      ink.beginPath();
      ink.arc(at.x, at.y, Math.max(5, at.r + 2.5), 0, TURN);
      ink.stroke();
    }
    if (labels !== 'none') {
      ink.font = `600 11px ${getComputedStyle(document.documentElement).getPropertyValue('--font-sans')}`;
      ink.textBaseline = 'middle';
      ink.lineJoin = 'round';
      ink.lineWidth = 3.5;
      for (let i = 0; i < Math.min(this.N, MOST_LABELS); i++) {
        const at = this.place(i);
        if (!at) continue;
        const text = String(labels === 'index' ? i : this.degree(i)), inside = at.r > 5 + 3 * text.length;
        ink.globalAlpha = at.front ? 1 : 0.35;
        ink.textAlign = inside ? 'center' : 'left';
        ink.strokeStyle = theme.paper(0.85);
        ink.fillStyle = theme.ink(1);
        const x = inside ? at.x : at.x + at.r + 3;
        ink.strokeText(text, x, at.y);
        ink.fillText(text, x, at.y);
      }
    }
    ink.restore();
  }

  // --------------------------------------------------------------- pointer

  /** The particle under a point on the screen, or -1. */
  look(sx, sy) {
    const found = [], { camera, positions: p } = this;
    // Just after a frame has come the sizes are still those of the one before. While a method runs that is often, so it must not matter.
    if (this.frame && this.radii) for (let i = 0; i < this.N; i++) {
      const [x, y, near, s] = camera.toScreen(p[3 * i], p[3 * i + 1], p[3 * i + 2]), r = Math.max(6, (this.radii[i] || 0) * s);
      if (s > 0 && (sx - x) ** 2 + (sy - y) ** 2 < r * r) found.push([i, near]);
    }
    found.sort((a, b) => b[1] - a[1]);
    return { sx, sy, particle: found.find(([i]) => !this.solid || this.surface.sees(camera.eye, this.#point(p, i)))?.[0] ?? -1 };
  }

  /** The point of the surface that is seen at a place on the screen, or null */
  surfaceAt(sx, sy) { return this.surface?.hit(...this.camera.ray(sx, sy))?.[0] ?? null; }

  /** All particles inside a loop on the screen: [[sx, sy], ...]. If the surface is solid, only those that can be seen. */
  inside(loop) {
    const found = [];
    for (let i = 0; i < this.N; i++) {
      const at = this.place(i);
      if (!at) continue;
      let within = false;
      for (let a = 0, b = loop.length - 1; a < loop.length; b = a++) {
        const [xa, ya] = loop[a], [xb, yb] = loop[b];
        if (ya > at.y !== yb > at.y && at.x < ((xb - xa) * (at.y - ya)) / (yb - ya) + xa) within = !within;
      }
      if (within) found.push(i);
    }
    return found;
  }

  /** Move by hand: 'turn', 'move' or 'zoom' */
  steer(how, dx, dy) {
    if (how === 'zoom') return this.zoom(Math.exp(-0.008 * dy));
    if (how === 'turn') this.camera.rotate(dx, dy);
    else this.camera.pan(dx, dy);
    this.app.emit('view');
    this.invalidate();
  }

  zoom(factor, sx = this.camera.width / 2, sy = this.camera.height / 2) {
    this.camera.zoomAt(sx, sy, factor);
    this.app.emit('view');
    this.invalidate();
  }

  #listen() {
    const canvas = this.over;
    const at = (event) => {
      const rect = canvas.getBoundingClientRect(), { shiftKey: shift, ctrlKey: ctrl, altKey: alt, metaKey: meta } = event;
      return { ...this.look(event.clientX - rect.left, event.clientY - rect.top), shift, ctrl, alt, meta };
    };
    const touches = new Map();
    let down = null, before = null;

    canvas.addEventListener('blur', () => canvas.classList.remove('by-pointer'));
    canvas.addEventListener('pointerdown', (event) => {
      canvas.classList.add('by-pointer');            // the frame that marks the focus is for the keyboard
      canvas.setPointerCapture(event.pointerId);
      if (document.activeElement !== canvas) document.activeElement?.blur();      // so that shortcuts do not end up in a control
      const p = at(event);
      if (event.pointerType === 'touch') touches.set(event.pointerId, p);
      if (touches.size === 2) {                    // two fingers: move and zoom
        if (down?.tool) this.app.tool.cancel?.();
        down = null;
        return;
      }
      // On a Mac, a click with Ctrl can come as one with the right button.
      const main = event.button === 0 || p.ctrl;
      down = { p, moved: false, main, tool: main && this.app.tool.start?.(p) === true, how: !main ? 'zoom' : p.shift ? 'move' : this.app.tool.moves ?? 'turn' };
      if (down.tool) this.invalidate();
    });

    canvas.addEventListener('pointermove', (event) => {
      const p = at(event);
      if (touches.has(event.pointerId) && touches.size === 2) {
        const [a, b] = [...touches.values()], other = a === touches.get(event.pointerId) ? b : a, last = touches.get(event.pointerId);
        const d0 = Math.hypot(last.sx - other.sx, last.sy - other.sy), d1 = Math.hypot(p.sx - other.sx, p.sy - other.sy);
        this.camera.pan((p.sx - last.sx) / 2, (p.sy - last.sy) / 2);
        touches.set(event.pointerId, p);
        this.zoom(d1 / Math.max(1, d0), (p.sx + other.sx) / 2, (p.sy + other.sy) / 2);
        return;
      }
      if (touches.has(event.pointerId)) touches.set(event.pointerId, p);
      this.pointer = p;
      if (down) {
        if (!down.moved && Math.hypot(p.sx - down.p.sx, p.sy - down.p.sy) < 4) return;
        const last = down.last ?? down.p;
        if (down.tool) this.app.tool.drag(p);
        else {
          this.steer(down.how, p.sx - last.sx, p.sy - last.sy);
          canvas.classList.add('is-dragging');
        }
        down.moved = true;
        down.last = p;
        this.invalidate();
      }
      this.app.emit('hover', p);
      if (this.app.tool.paint) this.invalidate();
    });

    const up = (event) => {
      const p = at(event), was = down;
      touches.delete(event.pointerId);
      down = null;
      canvas.classList.remove('is-dragging');
      if (!was) return;
      if (event.type === 'pointercancel') this.app.tool.cancel?.();
      else if (was.tool && was.moved) this.app.tool.end(p);
      else if (!was.moved && was.main) {
        this.app.tool.cancel?.();
        // The keys that were held when the button went down are the ones that count.
        const click = { ...p, shift: was.p.shift, ctrl: was.p.ctrl, alt: was.p.alt, meta: was.p.meta };
        const twice = before && event.timeStamp - before.time < 400 && Math.hypot(p.sx - before.sx, p.sy - before.sy) < 6 && !(click.shift || click.ctrl || click.alt || click.meta);
        if (twice && this.app.tool.twice) this.app.tool.twice({ ...click, particle: before.particle });
        else this.app.tool.click?.(click);
        before = twice ? null : { sx: p.sx, sy: p.sy, time: event.timeStamp, particle: p.particle };
      }
      if (event.pointerType === 'touch') this.pointer = null;
      this.invalidate();
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.app.emit('hover', null);
      this.invalidate();
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect(), lines = event.deltaMode === 1 ? 16 : 1;
      this.zoom(Math.exp(-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.0016)), event.clientX - rect.left, event.clientY - rect.top);
    }, { passive: false });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('keydown', (event) => {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!way) return;
      event.preventDefault();
      this.steer(event.shiftKey ? 'move' : 'turn', 24 * way[0], 24 * way[1]);
    });
  }

  /** The picture as one canvas, for export. factor: how many times more pixels than on screen in each direction. */
  compose(factor = 1) {
    const { ratio, painter: { gl } } = this, most = Math.min(8192, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
    this.ratio = Math.min(ratio * factor, most / Math.max(this.camera.width, this.camera.height));
    this.#setSize();
    this.#draw();
    const out = document.createElement('canvas');
    out.width = this.base.width;
    out.height = this.base.height;
    const ink = out.getContext('2d');
    ink.drawImage(this.base, 0, 0);
    ink.drawImage(this.over, 0, 0);
    const drawn = this.ratio;
    this.ratio = ratio;
    this.#setSize();
    this.#draw();
    return { picture: out, ratio: drawn };
  }
}
