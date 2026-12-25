// Builds the page around the App: top bar, tabs, status bar and what lies over the picture.

import { EXAMPLES } from '../examples/index.js';
import { App } from './app.js';
import { makeTools } from './tools/index.js';
import { live } from './ui/controls.js';
import { $, energyText, format, h } from './ui/dom.js';
import { GRAPHS, graphKey } from './ui/graphs.js';
import { icon } from './ui/icons.js';
import { updateLegends } from './ui/legend.js';
import { panels } from './ui/panels.js';
import { Sidebar } from './ui/sidebar.js';

function start() {
  const app = new App();
  window.thomson = app;                            // for looking around in the console, and for tests
  app.tools = makeTools(app);
  app.tool = app.tools[0];
  app.sidebar = new Sidebar(panels(app));
  topBar(app);
  statusBar(app);
  toolbar(app);
  overPicture(app);
  keys(app);
  return app;
}

function topBar(app) {
  const labelled = (id, name, label, onclick) => {
    $(id).replaceChildren(h('span', { class: 'button__icon', html: icon(name, 18) }), h('span', { class: 'button__label' }, label));
    $(id).onclick = onclick;
  };
  $('exampleSelect').append(...EXAMPLES.map((e) => h('option', { value: e.id }, e.label)));
  $('exampleSelect').onchange = async (event) => {
    await app.openExample(event.target.value);
    app.sidebar.open('guide');
  };
  app.on('scene', () => { $('exampleSelect').value = app.scene.id; });
  const run = () => labelled('runPauseBtn', app.running ? 'pause' : 'run', app.running ? 'Pause' : 'Run', () => app.toggle());
  app.on('running', run);
  run();
  labelled('stepBtn', 'step', 'Step', () => app.step());
  labelled('resetBtn', 'reset', 'Reset', () => app.reset());
  $('snapshotBtn').innerHTML = icon('snapshot', 18);
  $('snapshotBtn').onclick = () => app.savePicture();
  $('recenterViewBtn').innerHTML = icon('recenter', 18);
  $('recenterViewBtn').onclick = () => app.viewer.fit();
  $('themeToggleBtn').onclick = () => app.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  app.setTheme(document.documentElement.dataset.theme);
}

function statusBar(app) {
  const value = (read) => live(app, () => (app.frame ? read(app.frame.status) : '—'));
  const above = () => { const { energy } = app.reference, s = app.frame.status;  return s.approximate || !Number.isFinite(energy) ? '—' : Math.abs(s.energy - energy) < 2e-9 * Math.abs(energy) ? '0' : format(s.energy - energy); };
  $('statusbar').append(...[
    ['Particles', (s) => String(s.N)],
    ['Steps', (s) => String(s.steps)],
    ['Energy', energyText],
    [live(app, () => (app.frame && app.reference.known ? 'Above lowest known' : 'Above lowest here')), above],
    ['Largest force', (s) => format(s.largest)],
    ['Five / seven neighbours', (s) => (s.complete ? `${s.counts[1]} / ${s.counts[3]}` : '—')],
    ['Frames/s', () => (app.running && Number.isFinite(app.viewer.fps) ? app.viewer.fps.toFixed(0) : '—')],
  ].map(([name, read]) => h('div', { class: 'statusbar__item' }, h('span', {}, name), h('strong', {}, value(read)))));
}

function toolbar(app) {
  const bar = $('toolbar');
  const buttons = app.tools.map((tool) => (tool ? h('button', {
    type: 'button', class: 'toolbar__tool', title: `${tool.label} (${tool.key.toUpperCase()})`, 'aria-label': tool.label, 'aria-keyshortcuts': tool.key,
    html: icon(tool.icon, 20), onclick: () => app.useTool(tool),
  }) : h('hr', {})));
  bar.append(...buttons);
  bar.hidden = false;
  const update = () => {
    $('overlayCanvas').classList.toggle('is-aiming', app.tool !== app.tools[0] && !app.tool.moves);
    app.tools.forEach((tool, i) => tool && buttons[i].setAttribute('aria-pressed', String(tool === app.tool)));
  };
  app.on('tool', update);
  update();
}

function overPicture(app) {
  // Colour bars, a few times per second. The last change always gets there.
  let lastLegend = 0, legendKey = '', later = 0;
  const legends = () => {
    clearTimeout(later);
    lastLegend = performance.now();
    updateLegends(app);
  };
  app.on('coloured', () => {
    const wait = 250 - (performance.now() - lastLegend), { view } = app.scene, key = [view.colour, view.skin, view.map, view.background, app.viewer.dark, app.frame?.system].join('|');
    clearTimeout(later);
    if (key !== legendKey || wait <= 0) legends();
    else later = setTimeout(legends, wait);
    legendKey = key;
  });

  const zoom = () => { $('zoomLabel').textContent = `${Math.round((100 * app.viewer.camera.scale) / app.viewer.camera.fitted)}%`; };
  app.on('view', zoom);
  zoom();

  // One graph can lie on the picture
  let card = null;
  const showGraph = () => {
    const spec = GRAPHS[app.scene.view.graph], box = $('graphCard');
    box.hidden = !spec;
    box.replaceChildren();
    card = null;
    if (!spec) return app.viewer.cover(null);
    const graph = spec.make();
    box.append(h('div', { class: 'graph-card__head' }, h('strong', {}, spec.label),
      h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Close graph', onclick: () => app.change('view', 'graph', 'none') }, '×')), graph.element, ...[graphKey(spec)].filter(Boolean));
    card = { refresh: () => spec.fill(graph, app) };
    card.refresh();
    app.viewer.cover(box);
  };
  app.on('graph', showGraph);
  app.on('scene', showGraph);
  app.on('refresh', () => card?.refresh());
  // A graph that means nothing for another method makes room for one that does.
  app.on('method', () => {
    const spec = GRAPHS[app.scene.view.graph];
    if (spec?.needs && !spec.needs(app.scene)) app.change('view', 'graph', app.scene.view.graph === 'search' ? 'excess' : 'search' in GRAPHS && GRAPHS.search.needs(app.scene) ? 'search' : 'energy');
  });

  // What is under the pointer
  const charge = (q) => `${q > 0 ? '+' : ''}${format(q, 1)}`;
  const describe = (p) => {
    const box = $('hoverCard'), { viewer } = app, i = p?.particle ?? -1;
    const show = i >= 0 && i < viewer.N && !$('overlayCanvas').classList.contains('is-dragging');
    box.hidden = !show;
    if (!show) return;
    const z = viewer.degree(i), values = Object.entries(app.frame.values).map(([name, list]) => [name, format(list[i])]);
    box.replaceChildren(h('div', { class: 'hover-card__title' }, `Particle ${i}`), h('div', {}, h('strong', {}, String(z)), ` neighbours${z === 6 ? '' : `, charge ${charge(6 - z)}`}`),
      ...values.map(([name, text]) => h('div', {}, `${name} `, h('strong', {}, text))));
    const { width, height } = viewer.camera;
    box.style.left = `${p.sx + 18 + box.offsetWidth > width ? p.sx - 14 - box.offsetWidth : p.sx + 18}px`;
    box.style.top = `${Math.min(height - box.offsetHeight - 8, p.sy + 18)}px`;
  };
  app.on('hover', describe);
  app.on('refresh', () => describe(app.viewer.pointer && app.viewer.look(app.viewer.pointer.sx, app.viewer.pointer.sy)));

  // What is selected, and what can be done with it
  let shown = '';
  const inspect = () => {
    if (!app.frame) return;
    const ids = [...app.selection], p = app.frame.particle, one = ids.length === 1, { cap } = app;
    let title = '', rows = [], actions = [];
    if (cap && ids.length > 1) {
      const angle = Math.round(360 / cap.sides);
      title = `Scar with the charge ${charge(cap.charge)}`;
      rows = [['inside', String(cap.inside.length)], ['border', String(cap.border.length)],
        ['', cap.regular ? `The border has ${cap.sides} equal sides. After a turn by ${angle}° it fits again.` : 'The border is not regular, so a turn leaves a mismatch.']];
      actions = [['left', `Turn by ${angle}°`, () => app.turnScar(1)], ['right', `Turn by −${angle}°`, () => app.turnScar(-1)], ['remove', 'Take out', () => app.edit('remove', { ids: cap.inside })]];
    } else if (one) {
      title = `Particle ${ids[0]}`;
      if (p?.id === ids[0]) rows = [['neighbours', String(p.neighbours)], ['charge', charge(6 - p.neighbours)], ['energy', format(p.energy, 5)], ['strain', format(p.strain)], ['force', format(p.force)], ['closest', `${format(p.distance)} a`], ...(p.scar || p.neighbours !== 6 ? [['of its scar', charge(p.scar)]] : [])];
      actions = [['remove', 'Take out', () => app.edit('remove', { ids })], ...(p?.neighbours !== 6 ? [['scar', 'Its scar', () => app.selectScar(ids[0])]] : []),
        ['eye', 'Look at it', () => app.viewer.lookAt([...app.viewer.positions.subarray(3 * ids[0], 3 * ids[0] + 3)])]];
    } else if (ids.length > 1) {
      title = `${ids.length} particles`;
      const degrees = ids.map((i) => app.viewer.degree(i));
      rows = [['fives', String(degrees.filter((z) => z === 5).length)], ['sevens', String(degrees.filter((z) => z === 7).length)], ['charge', charge(degrees.reduce((sum, z) => sum + 6 - z, 0))]];
      actions = [['remove', 'Take out', () => app.edit('remove', { ids })]];
    }
    const what = `${title}|${actions.map((a) => a[1])}`, box = $('inspector');
    const list = () => h('dl', {}, ...rows.flatMap(([name, value]) => (name ? [h('dt', {}, name), h('dd', {}, value)] : [h('dd', { class: 'inspector__wide' }, value)])));
    if (what === shown) {                            // only the numbers have changed; leave the buttons alone
      box.querySelector('dl')?.replaceWith(list());
      return;
    }
    shown = what;
    box.replaceChildren(...(title ? [h('div', { class: 'inspector' },
      h('div', { class: 'inspector__head' }, h('strong', {}, title),
        h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Clear the selection', onclick: () => app.select() }, '×')),
      list(),
      h('div', { class: 'inspector__actions' }, ...actions.map(([name, label, onclick]) =>
        h('button', { type: 'button', class: 'button', onclick }, h('span', { html: icon(name, 15) }), label))))] : []));
  };
  app.on('refresh', inspect);
  app.on('selection', inspect);
}

function keys(app) {
  addEventListener('keydown', (event) => {
    if (event.target.closest('input, select, textarea')) return;
    const command = event.metaKey || event.ctrlKey;
    if (command && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      app.undo();
      return;
    }
    if (command || event.altKey) return;
    const actions = {
      ' ': () => app.toggle(),
      '.': () => app.step(),
      0: () => app.viewer.fit(),
      '+': () => app.viewer.zoom(1.2),
      '=': () => app.viewer.zoom(1.2),
      '-': () => app.viewer.zoom(1 / 1.2),
      u: () => app.undo(),
      Delete: () => app.selection.size && app.removeSelected(),
      Backspace: () => app.selection.size && app.removeSelected(),
      // One thing at a time: a loop that is being drawn, an open drawer, the tool, the selection
      Escape: () => app.tool.cancel?.() || app.sidebar.closeDrawer() || (app.tool !== app.tools[0] ? app.useTool(app.tools[0]) : app.select()),
    };
    const tool = app.tools.find((t) => t?.key === event.key.toLowerCase());
    const action = actions[event.key] ?? (tool && (() => app.useTool(tool)));
    if (!action || (event.key === ' ' && event.target.closest('button'))) return;
    event.preventDefault();
    action();
    app.viewer.invalidate();
  });
}

try {
  const app = start();
  await app.engine.ready;
  await app.openExample(new URL(location.href).searchParams.get('example'));
} catch (error) {
  console.error(error);
  const box = $('notice');
  box.hidden = false;
  box.classList.add('is-problem');
  box.textContent = `The page could not start. ${error.message}`;
}
