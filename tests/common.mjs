// Shared by the tests: the engine from the page, the worker of the page without a page, and ways to check numbers.

import createWebThomson from '../docs/engine/webthomson.mjs';
import { clone, defaultScene, readScene } from '../docs/js/scene.js';

export const { Engine } = await createWebThomson();

/** A scene from the settings that differ from the usual ones: { 'system.particles': 12, ... } */
export function scene(settings = {}, from = defaultScene()) {
  const s = clone(from);
  for (const [path, value] of Object.entries(settings)) {
    const [group, key] = path.split('.');
    if (!(key in s[group])) throw new Error(`There is no setting ${path}`);
    s[group][key] = value;
  }
  return readScene(s);
}

const ok = (problem) => { if (problem) throw new Error(problem); };

/** An engine with the system and the method of a scene */
export function engine(settings) {
  const { system, forces, method, points } = scene(settings), e = new Engine(), { name, ...rest } = method;
  ok(e.shape(system.surface === 'torus', system.ratio));
  if (system.start === 'random') ok(e.random(system.particles, system.seed));
  else if (system.start === 'spiral') ok(e.spiral(system.particles, system.twist));
  else if (system.start === 'icosahedral') ok(e.icosahedral(system.m, system.n));
  else ok(e.points(points));
  ok(e.power(forces.power));
  ok(e.sums(forces.sums, forces.theta));
  ok(e.settings({ ...rest, method: name }));
  return e;
}

/** Run until the method says that it is done, and return the state. */
export function finish(e, most = 200000) {
  for (let n = 0; n < most && !e.finished(); n += 1000) if (e.run(1000) < 1000 && !e.finished()) throw new Error(e.message());
  const status = e.status();
  if (!status.finished) throw new Error(`not done after ${most} steps`);
  return status;
}
export function relaxed(settings) {
  const e = engine(settings), status = finish(e);
  e.delete();
  return status;
}

/** The worker of the page. send() answers like the page's engine client, frames has all frames that came. Every frame counts as drawn. */
export async function startWorker() {
  const pending = new Map(), frames = [];
  let next = 1, ready;
  const started = new Promise((resolve) => { ready = resolve; });
  globalThis.postMessage = (data) => {
    if (data.type === 'ready') ready();
    else if (data.type === 'frame') {
      frames.push(data);
      setImmediate(() => onmessage({ data: { type: 'drawn' } }));
    } else {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error));
      else resolve(data.value);
    }
  };
  globalThis.onmessage = null;
  await import('../docs/js/worker.js');
  await started;
  const send = (type, payload) => new Promise((resolve, reject) => {
    pending.set(next, { resolve, reject });
    onmessage({ data: { type, id: next++, payload: structuredClone(payload) } });
  });
  const until = async (condition, seconds = 30) => {
    for (const start = performance.now(); !condition(frames.at(-1)); await new Promise((r) => { setTimeout(r, 2); })) if (performance.now() - start > 1000 * seconds) throw new Error('took too long');
    return frames.at(-1);
  };
  return { send, until, frames, get frame() { return frames.at(-1); } };
}

let failed = 0;
export function close(what, value, expected, tolerance) {
  const ok = Math.abs(value - expected) <= tolerance;
  if (!ok) failed++;
  console.log(`    ${ok ? 'ok    ' : 'FAILED'} ${what}: ${Number(value.toPrecision(11))}, expected ${Number(expected.toPrecision(11))} ± ${tolerance.toPrecision(2)}`);
}
export function check(what, ok) {
  if (!ok) failed++;
  console.log(`    ${ok ? 'ok    ' : 'FAILED'} ${what}`);
}

/** Run the tests whose name contains one of the words on the command line, or all. */
export async function runTests(tests) {
  const words = process.argv.slice(2), chosen = Object.entries(tests).filter(([name]) => !words.length || words.some((w) => name.includes(w)));
  for (const [name, test] of chosen) {
    console.log(name);
    const start = performance.now();
    try { await test(); } catch (error) { failed++; console.log(`    FAILED with ${error.stack}`); }
    console.log(`    (${((performance.now() - start) / 1000).toFixed(1)} s)`);
  }
  console.log(failed ? `${failed} checks FAILED` : `all checks passed in ${chosen.length} tests`);
  process.exit(failed || !chosen.length ? 1 : 0);
}
