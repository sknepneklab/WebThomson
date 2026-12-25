// Energies, defects and packings against published values.
//
//   node tests/physics.mjs [words]       runs the tests whose names contain one of the words

import { NUMBERS, known } from '../docs/js/known.js';
import { check, close, engine, finish, relaxed, runTests } from './common.mjs';

const search = (N, seed, hops) => {
  const e = engine({ 'system.particles': N, 'system.seed': seed, 'method.name': 'basin' });
  let best = Infinity;
  for (let done = 0; done < hops && !(best - known(N) < 1e-5); done = e.status().method.hops) {
    e.run(2000);
    best = e.status().method.lowest;
  }
  e.delete();
  return best;
};
const hopping = (numbers) => () => {
  for (const N of numbers) {
    let best = Infinity;
    for (let seed = 1; seed <= 6 && best - known(N) > 1e-5; seed++) best = Math.min(best, search(N, seed, 600));
    close(`N = ${N}`, best, known(N), 2e-5);
  }
};

runTests({
  'the table of lowest energies': () => {
    const rows = NUMBERS.map((N) => [N, known(N)]);
    check(`${rows.length} energies`, rows.length > 400);
    // Erber and Hockney: E ≈ N²/2 − 0.5510 N^1.5. A misprint or a slip in copying would stand out.
    const off = rows.filter(([N]) => N > 20).map(([N, E]) => (E - N * N / 2) / N ** 1.5);
    close('smallest coefficient', Math.min(...off), -0.552, 0.002);
    close('largest coefficient', Math.max(...off), -0.549, 0.002);
  },
  'small numbers': () => {
    for (let N = 2; N <= 15; N++) {
      const energies = Array.from({ length: 12 }, (_, k) => relaxed({ 'system.particles': N, 'system.seed': k + 1 }).energy);
      close(`N = ${N}, worst of 12 random starts`, Math.max(...energies), known(N), 1e-7);
    }
    const two = new Set(Array.from({ length: 40 }, (_, k) => relaxed({ 'system.particles': 16, 'system.seed': k + 1 }).energy.toFixed(4)));
    check(`N = 16 has two minima: ${[...two].join(' and ')}`, two.size === 2);
  },
  'icosahedral crystals': () => {
    for (const [m, n] of [[1, 0], [1, 1], [2, 1], [2, 2], [3, 1], [3, 2], [4, 1], [3, 3], [4, 2], [4, 3], [5, 2]]) {
      const s = relaxed({ 'system.start': 'icosahedral', 'system.m': m, 'system.n': n });
      close(`(${m}, ${n}), N = ${s.N}`, s.energy, known(s.N), 2e-6);
      check('  twelve fives and nothing else', s.counts[1] === 12 && s.defects === 12);
    }
    for (const [m, n] of [[2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [4, 4]]) {
      const s = relaxed({ 'system.start': 'icosahedral', 'system.m': m, 'system.n': n });
      check(`(${m}, ${n}), N = ${s.N} is above the lowest by ${(s.energy - known(s.N)).toFixed(4)}`, s.energy > known(s.N) + 0.01);
    }
  },
  'basin hopping 1': hopping([20, 30, 40, 50, 60, 61, 70, 80]),
  'basin hopping 2': hopping([90, 100, 110]),
  'basin hopping 3': hopping([120, 130, 150]),
  'genetic search': () => {
    for (const N of [30, 60, 100]) {
      let best = Infinity;
      for (let seed = 1; seed <= 6 && best - known(N) > 1e-5; seed++) best = Math.min(best, relaxed({ 'system.particles': N, 'system.seed': seed, 'method.name': 'genetic' }).lowest);
      close(`N = ${N}`, best, known(N), 2e-5);
    }
  },
  'from 12 to 32 to 92': () => {
    const e = engine({ 'system.particles': 12 });
    for (const [N, above] of [[12, 0], [32, 0], [92, 0.3271]]) {
      const s = finish(e);
      check(`N = ${s.N}`, s.N === N);
      close('  energy above the lowest known', s.energy - known(N), above, 1e-4);
      e.add_centres();
    }
    e.delete();
  },
  'jammed discs': () => {
    // Fejes Tóth for 12, Robinson for 24
    for (const [N, d] of [[12, Math.sqrt(2 - 2 / Math.sqrt(5))], [24, 0.7442063]]) close(`N = ${N}, smallest distance`, relaxed({ 'system.particles': N, 'method.name': 'discs' }).closest, d, 2e-6);
  },
  'charges add up': () => {
    for (const [surface, sum] of [['sphere', 12], ['torus', 0]]) for (const N of [30, 200, 1000]) {
      const e = engine({ 'system.surface': surface, 'system.particles': N });
      let good = true;
      for (let k = 0; k < 40; k++) {
        const s = e.status();
        good &&= s.complete && s.charge === sum;
        e.run(5);
      }
      check(`${surface}, N = ${N}: always ${sum}`, good);
      e.delete();
    }
  },
  'crowding on a torus': () => {
    const outer = (power) => {
      const e = engine({ 'system.surface': 'torus', 'system.ratio': 1.8, 'system.particles': 500, 'forces.power': power, 'method.tolerance': 1e-6 });
      finish(e);
      const r = e.precise();
      let many = 0;
      for (let i = 0; i < 500; i++) many += Math.hypot(r[3 * i], r[3 * i + 1]) > 1;
      e.delete();
      return many / 500;
    };
    close('n = 1: part of the particles on the outer half', outer(1), 0.855, 0.01);
    close('n = 3', outer(3), 0.69, 0.01);
    close('n = 12, nearly the part of the area', outer(12), 0.5 + 1 / (1.8 * Math.PI), 0.01);
  },
  'a crystal melts': () => {
    const defects = (T) => {
      const e = engine({ 'system.start': 'icosahedral', 'system.m': 6, 'system.n': 0, 'method.name': 'montecarlo', 'method.temperature': T });
      e.run(500);
      let sum = 0;
      for (let k = 0; k < 40; k++) {
        e.run(25);
        sum += e.status().defects / 40;
      }
      e.delete();
      return sum;
    };
    const [cold, hot] = [defects(0.005), defects(0.02)];
    check(`mean number of defects: ${cold.toFixed(0)} at T = 0.005, ${hot.toFixed(0)} at T = 0.02`, cold < 40 && hot > 80);
  },
});
