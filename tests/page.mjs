// The parts of the page that work without a page: scenes, examples, and the worker with the changes made by hand.
//
//   node tests/page.mjs [words]       runs the tests whose names contain one of the words

import { existsSync, readFileSync } from 'node:fs';
import { EXAMPLES } from '../docs/examples/index.js';
import { REFERENCES } from '../docs/js/references.js';
import { METHODS, clone, defaultScene, icosahedral, readPoints, readScene } from '../docs/js/scene.js';
import { Surface } from '../docs/js/surface.js';
import { check, close, runTests, scene, startWorker } from './common.mjs';

const worker = await startWorker(), { send, until } = worker;
const refused = (action) => { try { action(); } catch (error) { return error.message; } return null; };
const refusedBy = (promise) => promise.then(() => null, (error) => error.message);
const example = (id) => readScene({ format: 'webthomson-scene', version: 1, ...EXAMPLES.find((e) => e.id === id).scene });
const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-12);

await runTests({
  'examples: texts and buttons': () => {
    for (const e of EXAMPLES) {
      const first = example(e.id), problems = [];
      for (const { tries = [] } of e.guide.sections) for (const t of tries) if (t.set) {
        const problem = refused(() => scene(t.set, first));
        if (problem) problems.push(`${t.label}: ${problem}`);
      }
      for (const key of e.guide.references ?? []) if (!REFERENCES[key]) problems.push(`no reference ${key}`);
      check(`${e.id} ${problems.join(', ')}`, !problems.length);
    }
  },
  'examples: run': async () => {
    for (const e of EXAMPLES) {
      const s = example(e.id);
      await send('create', { scene: s });
      const { N, energy } = worker.frame.status, wanted = s.system.start === 'icosahedral' ? icosahedral(s.system.m, s.system.n) : s.system.particles;
      await send('run');
      await until((f) => f.status.steps >= 20 || f.finished);
      await send('pause');
      check(`${e.id}: ${N} particles, energy ${energy.toPrecision(6)} to ${worker.frame.status.energy.toPrecision(6)}`, N === wanted && Number.isFinite(worker.frame.status.energy));
    }
  },
  'every method, both surfaces, several powers': async () => {
    for (const name of Object.keys(METHODS)) for (const surface of ['sphere', 'torus']) {
      let good = true;
      for (const power of [0, 1, 6, 12]) for (const N of [2, 5, 80]) {
        await send('create', { scene: scene({ 'system.surface': surface, 'system.particles': N, 'forces.power': power, 'method.name': name }) });
        await send('step', { steps: 30 });
        const f = worker.frame, on = new Surface(surface === 'torus' ? f && defaultScene().system.ratio : 0);
        good &&= Number.isFinite(f.status.energy) && f.positions.every(Number.isFinite);
        for (let i = 0; i < N; i++) good &&= Math.abs(on.distance([...f.positions.subarray(3 * i, 3 * i + 3)])) < 1e-5;
      }
      check(`${name} on a ${surface}`, good);
    }
  },
  'changes by hand': async () => {
    await send('create', { scene: scene({ 'system.particles': 100 }) });
    const start = [...await send('points')];
    await send('edit', { what: 'add', at: [0, 0, 2] });
    let r = await send('points');
    check('a new particle is on the surface and comes last', worker.frame.status.N === 101 && near([...r.subarray(300)], [0, 0, 1]));
    await send('edit', { what: 'remove', ids: [5, 0] });
    r = await send('points');
    check('two are taken out, and the page is told which', worker.frame.status.N === 99 && String(worker.frame.removed) === '0,5' && near([...r.subarray(0, 3)], start.slice(3, 6)));
    await send('edit', { what: 'move', id: 3, to: [3, 0, 0] });
    await send('edit', { what: 'move', id: 3, to: [0, 3, 0], part: true });
    r = await send('points');
    check('one is moved', near([...r.subarray(9, 12)], [0, 1, 0]));
    check('a movement in parts counts once', worker.frame.undo === 3);
    for (let k = 0; k < 3; k++) await send('undo');
    check('everything is taken back', near([...await send('points')], start) && worker.frame.undo === 0);
    await send('edit', { what: 'midpoints' });
    check('a particle for every edge', worker.frame.status.N === 100 + 3 * 98);
    await send('undo');
    await send('edit', { what: 'centres' });
    check('a particle for every triangle', worker.frame.status.N === 100 + 2 * 98);
  },
  'changes during a run': async () => {
    await send('create', { scene: scene({ 'system.particles': 200 }) });
    await send('run');
    for (let k = 0; k < 10; k++) {
      await send('edit', { what: 'addRandom' });
      await until((f) => f.running && f.status.steps > 0);
      await send('edit', { what: 'removeRandom' });
      await send('edit', { what: 'move', id: k, to: [Math.random() - 0.5, Math.random() - 0.5, 1] });
    }
    check('it goes on', worker.frame.running);
    const last = await until((f) => f.finished);
    check(`and arrives: ${last.status.message}`, last.status.N === 200 && last.status.largest < 1e-9);
  },
  'scars': async () => {
    await send('create', { scene: scene({ 'system.particles': 1000, 'method.speed': 100 }) });
    await send('run');
    const f = await until((x) => x.finished), z = (i) => f.mesh.start[i + 1] - f.mesh.start[i], defects = Array.from({ length: 1000 }, (_, i) => i).filter((i) => z(i) !== 6);
    let regular = 0, all = 0, sums = true;
    const seen = new Set();
    for (const i of defects) if (!seen.has(i)) {
      const cap = await send('cap', { id: i });
      cap.inside.forEach((k) => seen.add(k));
      sums &&= cap.inside.reduce((sum, k) => sum + 6 - z(k), 0) === 6 - cap.sides && cap.border.every((k) => z(k) === 6);
      all++;
      if (!cap.regular) continue;
      const before = worker.frame.status.energy;
      await send('edit', { what: 'turn', ids: cap.inside, around: cap.border, angle: (2 * Math.PI) / cap.sides });
      const changed = Math.abs(worker.frame.status.energy - before) > 1e-3;
      await send('undo');
      regular += changed && Math.abs(worker.frame.status.energy - before) < 1e-8;
    }
    check(`${all} scars, ${regular} with a regular border; all could be turned and taken back`, all >= 10 && regular > 0);
    check('the charge inside is six less the sides, and the border has none', sums);
    check('a particle in the perfect lattice has no scar', (await send('cap', { id: Array.from({ length: 1000 }, (_, i) => i).find((i) => [i, ...f.mesh.neighbours.subarray(f.mesh.start[i], f.mesh.start[i + 1])].every((k) => z(k) === 6)) })).inside.length === 0);
  },
  'what is refused': async () => {
    await send('create', { scene: scene({ 'system.particles': 50 }) });
    const before = [...await send('points')], own = scene();
    own.system.start = 'points';
    own.points = [0, 0, 1, 0, 0, 1];
    check(`twins: ${await refusedBy(send('create', { scene: own }))}`, near([...await send('points')], before));
    check(`too few: ${await refusedBy(send('edit', { what: 'remove', ids: Array.from({ length: 49 }, (_, i) => i) }))}`, near([...await send('points')], before));
    for (const [what, change] of Object.entries({ format: (x) => { x.format = 'x'; }, number: (x) => { x.system.particles = 1e9; }, word: (x) => { x.method.name = 'magic'; }, type: (x) => { x.view.mesh = 'yes'; } })) {
      const bad = clone(defaultScene());
      change(bad);
      const text = refused(() => readScene(bad));
      check(`${what}: ${text}`, text);
    }
    for (const text of ['', '1 2', '1 2 x']) check(`points “${text}”: ${refused(() => readPoints(text))}`, refused(() => readPoints(text)));
  },
  'a saved scene comes back': async () => {
    await send('create', { scene: scene({ 'system.surface': 'torus', 'system.particles': 60 }) });
    await send('step', { steps: 40 });
    const saved = scene({ 'system.surface': 'torus' }), { energy } = worker.frame.status;
    saved.points = [...await send('points')];
    saved.system.start = 'points';
    await send('create', { scene: readScene(JSON.parse(JSON.stringify(saved))) });
    close('energy', worker.frame.status.energy, energy, 1e-9);
  },
  'surface geometry agrees with the engine': async () => {
    for (const ratio of [0, 1.05, 1.8, 5]) {
      const surface = new Surface(ratio);
      await send('create', { scene: scene({ 'system.surface': ratio ? 'torus' : 'sphere', 'system.ratio': ratio || 2, 'system.particles': 40 }) });
      let worst = 0;
      for (let k = 0; k < 40; k++) {
        const at = [0, 1, 2].map(() => 2.4 * Math.random() - 1.2);
        await send('edit', { what: 'move', id: 0, to: at });
        const [x, y, z] = await send('points'), p = surface.project(at);
        worst = Math.max(worst, Math.hypot(x - p[0], y - p[1], z - p[2]));
      }
      check(`${ratio ? `torus ${ratio}` : 'sphere'}: largest difference ${worst.toExponential(1)}`, worst < 1e-12);
    }
  },
  'the page has all its files': () => {
    const root = new URL('../docs/', import.meta.url), html = readFileSync(new URL('index.html', root), 'utf8');
    for (const [, path] of html.matchAll(/(?:src|href)="(\.?\/?[^":#]+)"/g)) check(path, existsSync(new URL(path, root)));
  },
});
