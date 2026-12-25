// The graphs of the page and the record of values behind them.

import { minimises, searches } from '../scene.js';
import { QUANTITIES, kindOf, unpack } from '../view/colour.js';
import { h } from './dom.js';
import { BarGraph, LineGraph } from './graph.js';

const MOST = 1200;                 // samples kept; beyond that every second one is dropped

/** Values against the number of steps, thinned out as a run gets long. */
export class History {
  constructor() { this.clear(); }

  clear() {
    this.every = 1;
    this.count = 0;
    this.rows = [];
  }

  add(row) {
    const last = this.rows.at(-1);
    if (last && row.step < last.step) this.clear();       // it starts again
    else if (last && row.step === last.step) {            // paused, or something changed at the same instant
      this.rows[this.rows.length - 1] = row;
      return;
    }
    if (this.count++ % this.every) return;
    this.rows.push(row);
    if (this.rows.length < MOST) return;
    this.rows = this.rows.filter((_, i) => i % 2 === 0);
    this.every *= 2;
  }

  column(name) { return { x: this.rows.map((row) => row.step), y: this.rows.map((row) => row[name]) }; }
}

/** The names of the lines, for a graph that has several. */
export const graphKey = (spec) => spec.key && h('div', { class: 'graph__key' }, ...spec.key.map((name) => h('span', {}, h('i'), name)));

const axes = (yName, more = {}) => ({ xLabel: 'steps', xName: 'steps', yLabel: yName, yName, ...more });

// needs: a condition on the scene without which the graph says nothing
export const GRAPHS = {
  excess: {
    label: 'Energy above the lowest', needs: (scene) => !searches(scene),
    make: () => new LineGraph('Energy above the lowest known energy against steps', axes('energy above the lowest', { logY: true })),
    fill: (graph, app) => {
      if (!app.frame) return;
      const { energy, known } = app.reference, { x, y } = app.history.column('energy');
      graph.set([{ x, y: y.map((e) => e - energy) }], { yLabel: known ? 'above the lowest known' : 'above the lowest here' });
    },
  },
  energy: {
    label: 'Energy',
    make: () => new LineGraph('Energy against steps', axes('energy')),
    fill: (graph, app) => {
      const { x, y } = app.history.column('energy');
      // The first steps from a random start are so high that nothing else could be seen.
      const sorted = [...y].sort((a, b) => a - b), high = sorted[Math.floor(0.9 * (sorted.length - 1))], low = sorted[0];
      graph.set([{ x, y: y.map((e) => (y.length > 20 && e > high + 2 * (high - low) ? NaN : e)) }]);
    },
  },
  force: {
    label: 'Forces that are left', key: ['typical (r.m.s.)', 'largest'], needs: minimises,
    make: () => new LineGraph('Forces against steps', axes('force', { logY: true })),
    fill: (graph, app) => graph.set([['largest', 'largest', 1], ['typical', 'typical (r.m.s.)', 0]].map(([column, label, tone]) => ({ ...app.history.column(column), label, tone }))),
  },
  search: {
    label: 'Course of the search', key: ['lowest', 'tried', 'goes on from'], needs: searches,
    make: () => new LineGraph('Energy of every attempt', { xLabel: 'attempts', xName: 'attempt', yName: 'above the lowest', wait: 'Press Run to search', least: 0.01 }),
    fill: (graph, app) => {
      const { trace, status } = app.frame ?? {};
      if (!trace?.[0].length) return graph.set([]);
      const [tried, current, lowest] = trace, n = tried.length, count = status.method.hops ?? status.method.tried, x = Array.from({ length: n }, (_, i) => count - n + i + 1);
      const { energy, known } = app.reference, best = lowest[n - 1], sorted = [...tried].sort((a, b) => a - b), high = best + 1.5 * (sorted[Math.floor(0.95 * (n - 1))] - best) + 0.01;
      const above = (list) => Array.from(list, (e) => (e > high ? NaN : e - energy));         // a few attempts end far up
      graph.set([{ x, y: above(tried), label: 'tried', tone: 1, dots: true }, { x, y: above(current), label: 'goes on from', tone: 2, dashed: true }, { x, y: above(lowest), label: 'lowest', tone: 0 }],
        { yLabel: known ? 'above the lowest known' : 'above the lowest here' });
    },
  },
  defects: {
    label: 'Defects',
    make: () => new LineGraph('Particles without six neighbours against steps', axes('without six neighbours', { least: 4 })),
    fill: (graph, app) => graph.set([app.history.column('defects')]),
  },
  closest: {
    label: 'Smallest distance',
    make: () => new LineGraph('Smallest distance between two particles against steps', axes('smallest distance', { least: 1e-4 })),
    fill: (graph, app) => graph.set([app.history.column('closest')]),
  },
};
export const graphsFor = (scene) => Object.entries(GRAPHS).filter(([, spec]) => !spec.needs || spec.needs(scene));

/** How the quantity that is shown by colour is distributed. */
export function histogram(app) {
  const graph = new BarGraph('Distribution over particles', {});
  graph.fill = () => {
    const { viewer, scene: { view } } = app, name = view.skin !== 'plain' ? view.skin : view.colour, quantity = QUANTITIES[name], scale = viewer.scales[view.skin !== 'plain' ? 'skin' : 'balls'];
    if (!quantity || !app.frame || viewer.stale) return graph.set([]);
    const kinds = !!quantity.kinds, all = kinds ? Array.from({ length: viewer.N }, (_, i) => viewer.degree(i)) : app.frame.values[name];
    const values = Array.from(all ?? []).filter(Number.isFinite);
    if (!values.length || (!kinds && !scale.table)) return graph.set([]);
    let low = values.reduce((a, b) => Math.min(a, b)), high = values.reduce((a, b) => Math.max(a, b)), n = 24;
    const discrete = kinds || name === 'scar';
    if (discrete) {
      [low, high] = [low - 0.5, high + 0.5];
      n = high - low;
    } else if (high - low < 1e-6 * Math.max(1e-6, Math.abs(high))) [low, high] = [low - Math.max(1e-6, 0.01 * Math.abs(low)), high + Math.max(1e-6, 0.01 * Math.abs(high))];
    const bars = Array.from({ length: n }, (_, i) => {
      const from = low + (i * (high - low)) / n, to = low + ((i + 1) * (high - low)) / n;
      return { from, to, count: 0, colour: unpack(kinds ? viewer.theme.balls[kindOf((from + to) / 2)] : scale.colour((from + to) / 2)) };
    });
    for (const v of values) bars[Math.max(0, Math.min(n - 1, Math.floor(((v - low) / (high - low)) * n)))].count++;
    graph.set(bars, { xLabel: quantity.label.toLowerCase(), discrete });
  };
  return graph;
}
