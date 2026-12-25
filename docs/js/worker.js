// Owns the engine. The page sends commands and gets frames back.
//
// After each frame the worker waits until the page has drawn it, so the two can never drift apart and frames do not
// pile up.

import createWebThomson from '../engine/webthomson.mjs';

const LONGEST_FRAME = 40;          // ms spent stepping before a frame is sent, whatever the speed says
const TRACE = 500;                 // attempts of a search that the graph shows
const UNDO = 30;                   // changes by hand that can be taken back

const { Engine } = await createWebThomson();
let engine = null;
let running = false;
let waiting = false;               // a frame is on its way to the page
let scheduled = false;
let speed = 2;
let shown = { values: [], mesh: true };
let msPerStep = 0.1;
let systemNumber = 0;
let removed = null;                // particles that were taken out since the last frame
let undo = [];

const check = (problem) => { if (problem) throw new Error(problem); };

function apply(e, { forces, method }) {
  const { name, ...settings } = method;
  check(e.power(forces.power));
  check(e.sums(forces.sums, forces.theta));
  check(e.settings({ ...settings, method: name }));
}

function sendFrame(extra = {}) {
  if (!engine) return;
  const status = engine.status(), frame = { type: 'frame', system: systemNumber, running, status, removed, undo: undo.length, values: {}, ...extra };
  removed = null;
  frame.positions = engine.positions();
  if (shown.mesh) frame.mesh = engine.mesh();
  for (const name of shown.values) frame.values[name] = engine.values(name);
  if ('lowest' in status.method) frame.trace = engine.trace(TRACE);
  if (shown.chosen >= 0 && shown.chosen < status.N) {
    frame.particle = { id: shown.chosen };
    for (const name of ['energy', 'strain', 'force', 'distance', 'neighbours', 'scar']) frame.particle[name] = engine.values(name)[shown.chosen];
  }
  waiting = true;
  const transfer = [frame.positions, ...Object.values(frame.values), ...Object.values(frame.mesh ?? {}), ...(frame.trace ?? [])].filter(ArrayBuffer.isView).map((a) => a.buffer);
  postMessage(frame, transfer);
}

function tick() {
  scheduled = false;
  if (!running || waiting) return;
  const n = Math.max(1, Math.min(speed, Math.floor(LONGEST_FRAME / msPerStep))), before = performance.now(), done = engine.run(n);
  if (done > 0) msPerStep = 0.8 * msPerStep + (0.2 * (performance.now() - before)) / done;
  if (engine.finished()) {
    running = false;
    sendFrame({ finished: true });
  } else if (done < n) {
    running = false;
    sendFrame({ stopped: engine.message() });
  } else sendFrame();
}

function schedule() {
  if (scheduled || !running || waiting) return;
  scheduled = true;
  setTimeout(tick, 0);
}

/** Changes that the user makes to the particles. They can be taken back, and a run goes on. */
const edits = {
  add({ at }) { check(engine.add(...at)); },
  addRandom() { check(engine.add_random()); },
  remove({ ids }) {
    check(engine.remove(ids));
    removed = [...new Set(ids)].sort((a, b) => a - b);
  },
  removeRandom() { edits.remove({ ids: [Math.floor(Math.random() * engine.size())] }); },
  move({ id, to }) { check(engine.move(id, ...to)); },
  midpoints() { check(engine.add_midpoints()); },
  centres() { check(engine.add_centres()); },
  turn({ ids, angle, around }) { check(engine.turn(ids, angle, around)); },
  lowest() { check(engine.show_lowest()); },
};

const commands = {
  create({ scene }) {
    // Try it with a new engine if the system is not there yet; if it fails, the one on screen stays.
    const e = engine ?? new Engine(), { system, points } = scene, before = engine && { points: engine.precise(), shape: engine.shaped };
    try {
      check(e.shape(system.surface === 'torus', system.ratio));
      e.shaped = [system.surface === 'torus', system.ratio];
      if (system.start === 'random') check(e.random(system.particles, system.seed));
      else if (system.start === 'spiral') check(e.spiral(system.particles, system.twist));
      else if (system.start === 'icosahedral') check(e.icosahedral(system.m, system.n));
      else check(e.points(points));
      apply(e, scene);
      if (system.start === 'points' && !Number.isFinite(e.status().energy)) throw new Error('Two of the points are at the same place.');
    } catch (error) {
      if (before) {
        e.shape(...before.shape);
        e.points(before.points);
      }
      throw error;
    }
    engine = e;
    speed = scene.method.speed;
    systemNumber++;
    running = false;
    undo = [];
    msPerStep = 0.1;
  },
  settings({ scene }) {
    apply(engine, scene);
    speed = scene.method.speed;
  },
  show(what) { shown = { ...shown, ...what }; },
  run() {
    if (engine.finished()) engine.again();                                      // a search starts once more, a minimum is confirmed
    running = true;
  },
  pause() { running = false; },
  step({ steps }) {
    running = false;
    if (engine.finished()) return;
    if (engine.run(steps) < steps && !engine.finished()) throw new Error(engine.message());
  },
  /** part: this change belongs to the one before, as when a particle is dragged */
  edit({ what, part = false, ...details }) {
    const before = part ? null : engine.precise();
    edits[what](details);
    if (before) undo = [...undo.slice(1 - UNDO), before];
  },
  undo() {
    const before = undo.pop();
    if (!before) return;
    const same = before.length === 3 * engine.size();
    check(engine.points(before));
    if (!same) systemNumber++;                                                  // numbers of particles have changed
  },
  cap: ({ id }) => engine.cap(id),
  points: () => engine.precise(),
  /** Everything about all particles, for a file */
  table() {
    const r = engine.precise(), N = engine.size(), table = { id: Array.from({ length: N }, (_, i) => i) };
    'xyz'.split('').forEach((axis, k) => { table[axis] = Array.from({ length: N }, (_, i) => r[3 * i + k]); });
    for (const name of ['neighbours', 'scar', 'energy', 'strain', 'force', 'distance']) table[name] = [...engine.values(name)];
    return table;
  },
};

onmessage = ({ data }) => {
  if (data.type === 'drawn') {
    waiting = false;
    schedule();
    return;
  }
  const reply = { type: 'reply', id: data.id };
  try {
    reply.value = commands[data.type](data.payload ?? {});
  } catch (error) {
    reply.error = error.message || String(error);
  }
  if (!['cap', 'points', 'table'].includes(data.type)) sendFrame();              // first, so the page has seen the result when the command is done
  postMessage(reply);
  schedule();
};

postMessage({ type: 'ready' });
