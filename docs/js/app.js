// The state of the page and everything that can be done to it.
//
// The scene holds all settings, and the worker holds the particles. A change of a setting goes through change(), which
// updates the scene and tells whoever needs to know. Changes of the particles by hand go through edit(). Parts of the
// page listen with on().

import { EXAMPLES } from '../examples/index.js';
import { EngineClient } from './engine-client.js';
import { agrees, knownFor } from './known.js';
import { FORMAT, METHODS, VERSION, clone, defaultScene, readPoints, readScene } from './scene.js';
import { $, download, energyText, format, h } from './ui/dom.js';
import { History } from './ui/graphs.js';
import { icon } from './ui/icons.js';
import { drawLegends } from './ui/legend.js';
import { Viewer } from './view/viewer.js';

const NOT_ENERGY = ['local', 'springs', 'discs'];         // methods that end somewhere else than at a minimum of the energy

export class App {
  constructor() {
    this.listeners = new Map();
    this.scene = defaultScene();
    this.frame = null;
    this.running = false;
    this.history = new History();
    this.selection = new Set();                 // numbers of particles
    this.cap = null;                            // a scar that was picked, with its surroundings: { inside, border, sides, regular, charge }
    this.live = new Set();                      // functions that refresh numbers in the panels
    this.shownGraphs = new Set();
    this.tool = {};                             // the tool in use; see js/tools/index.js
    this.viewer = new Viewer($('stage'), this);
    this.engine = new EngineClient({
      onFrame: (frame) => this.#receive(frame),
      onCrash: (message) => this.notice(message, true),
    });
    this.on('drawn', () => {
      this.engine.drawn();
      this.#refresh();
    });
  }

  on(event, listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(listener);
  }

  emit(event, detail) {
    for (const listener of this.listeners.get(event) ?? []) listener(detail);
  }

  // ----------------------------------------------------------------- frames

  #receive(frame) {
    const before = this.frame, fresh = frame.system !== before?.system, s = frame.status, other = fresh || s.N !== before.status.N;
    this.frame = frame;
    if (fresh) this.selection.clear();
    if (other) {
      this.cap = null;
      this.history.clear();
    }
    if (frame.removed) {                         // the others have moved up in the list
      const left = [...this.selection].filter((i) => !frame.removed.includes(i));
      this.selection = new Set(left.map((i) => i - frame.removed.filter((r) => r < i).length));
    }
    this.history.add({ step: s.steps, energy: s.energy, largest: s.largest, typical: s.typical, defects: s.defects, closest: s.closest, lowest: s.lowest });
    this.viewer.show(frame);
    if (other || frame.removed) this.emit('selection');
    if (fresh) this.emit('system');
    if (frame.stopped) {
      this.setRunning(false);
      this.notice(frame.stopped, true);
    }
    if (frame.finished) {
      this.setRunning(false);
      this.notice(this.#result(s));
    }
    this.emit('frame', frame);
  }

  #result(s) {
    const { name } = this.scene.method;
    return NOT_ENERGY.includes(name) || !s.message.startsWith('This is a minimum') && !METHODS[name].search ? s.message
      : `${s.message} ${this.compare(s) || `The energy is ${energyText(s)}.`}`;
  }

  /** The lowest energy that is known for this system: from the table, or else what has been found here */
  get reference() {
    const { N, lowest } = this.frame.status, known = knownFor(this.scene, N);
    return known !== undefined ? { energy: known, known: true } : { energy: lowest, known: false };
  }

  /** How good is this energy? In words, or nothing if there is no table for the system. */
  compare(s) {
    const known = knownFor(this.scene, s.N);
    if (known === undefined || s.approximate) return '';
    if (agrees(s.energy, known)) return `This is the lowest energy that is known for ${s.N} charges.`;
    if (s.energy < known) return `This is lower than the lowest energy in the table, ${known}!`;
    return `The energy is ${format(s.energy - known)} above the lowest one that is known.`;
  }

  /** Numbers and graphs are for reading, so a few times per second is enough. */
  #refresh(now = performance.now()) {
    if (this.running && now - (this.refreshed ?? 0) < 160) return;
    this.refreshed = now;
    for (const refresh of this.live) if (!refresh()) this.live.delete(refresh);
    for (const graph of this.shownGraphs) {
      if (graph.element.isConnected) {
        graph.used = true;
        graph.refresh();
      } else if (graph.used) this.shownGraphs.delete(graph);
    }
    this.emit('refresh');
  }

  // ---------------------------------------------------------------- running

  setRunning(running) {
    this.running = running;
    this.emit('running');
  }

  async run() {
    if (this.running) return;
    this.notice(null);
    this.setRunning(true);
    await this.engine.send('run');
  }

  async pause() {
    if (!this.running) return;
    this.setRunning(false);
    await this.engine.send('pause');
  }

  toggle() { return this.running ? this.pause() : this.run(); }

  async step() {
    this.setRunning(false);
    await this.try(() => this.engine.send('step', { steps: this.scene.method.speed }));
  }

  /** Do something that can be refused, and show the reason if it is. Returns true on success. */
  async try(action) {
    try {
      this.notice(null);
      await action();
      return true;
    } catch (error) {
      this.notice(error.message, true);
      return false;
    }
  }

  // --------------------------------------------------------------- settings

  /** Change one setting. The panel is drawn again if other controls depend on it. */
  change(group, key, value) {
    if (this.scene[group][key] === value) return;
    this.scene[group][key] = value;
    if (group === 'view') {
      this.show();
      if (key === 'perspective') this.viewer.camera.perspective = value;
      if (['colour', 'skin'].includes(key)) this.sidebar.renderPanel();
      if (key === 'graph') this.emit('graph');
      return;
    }
    if (group === 'method' && key === 'name') {
      this.scene.method.speed = METHODS[value].speed;
      this.emit('method');
    }
    if (group === 'system') this.reset();
    else this.#sendSettings();
    if (typeof value !== 'number' || ['power', 'm', 'n'].includes(key)) this.sidebar.renderPanel();
  }

  /** Sliders can fire faster than the worker answers, so only the latest settings are sent. */
  async #sendSettings() {
    this.unsent = true;
    if (this.sending) return;
    this.sending = true;
    while (this.unsent) {
      this.unsent = false;
      await this.try(() => this.engine.send('settings', { scene: clone(this.scene) }));
    }
    this.sending = false;
  }

  /** Tell the worker which values the picture needs. */
  async show() {
    const { colour, skin } = this.scene.view;
    this.viewer.recolour();
    await this.engine.send('show', {
      values: [...new Set([colour, skin])].filter((name) => !['plain', 'neighbours'].includes(name)), chosen: this.selection.size === 1 ? [...this.selection][0] : -1,
    });
  }

  hold(part, held) {
    this.viewer.scales[part].held = held;
    this.viewer.recolour();
  }

  // ----------------------------------------------------------------- system

  /** Make the system described by the scene. If that is refused, the old settings come back. */
  async build() {
    this.setRunning(false);
    try {
      await this.engine.send('create', { scene: clone(this.scene) });
      this.good = clone(this.scene);
      this.notice(null);
      return true;
    } catch (error) {
      if (this.good) this.scene = { ...clone(this.good), view: this.scene.view };
      this.notice(error.message, true);
      this.sidebar.renderPanel();
      return false;
    }
  }

  /** Start again from the same arrangement, running if it was running. */
  async reset() {
    const running = this.running;
    if (!(await this.build())) return;
    if (running) await this.run();
  }

  /** Place the particles anew, somewhere else if they are placed at random. */
  async again() {
    if (this.scene.system.start === 'random') this.scene.system.seed = 1 + Math.floor(Math.random() * 1e6 - 1);
    await this.reset();
    this.sidebar.renderPanel();
  }

  async openExample(id) {
    const example = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
    await this.loadScene({ format: FORMAT, version: VERSION, ...example.scene, id: example.id, label: example.label });
    const url = new URL(location.href);
    if (example.id === EXAMPLES[0].id) url.searchParams.delete('example');
    else url.searchParams.set('example', example.id);
    history.replaceState(null, '', url);
  }

  async loadScene(source) {
    this.scene = readScene(source);
    this.good = null;
    this.viewer.camera.following = true;
    this.viewer.camera.perspective = this.scene.view.perspective;
    this.emit('scene');
    await this.show();
    await this.build();
    this.viewer.lookFrom('slanted');
    this.useTool(this.tools[0]);
    this.sidebar.renderPanel();
  }

  /** One of the buttons in the guide. set changes settings, run does anything else, look turns the picture. */
  async attempt({ set = {}, run, look, start = true }) {
    await this.try(async () => {
      const groups = new Set(Object.keys(set).map((path) => path.split('.')[0]));
      if (set['method.name'] && !set['method.speed']) set = { ...set, 'method.speed': METHODS[set['method.name']].speed };
      for (const [path, value] of Object.entries(set)) {
        const [group, key] = path.split('.');
        this.scene[group][key] = value;
      }
      this.scene = readScene(this.scene);
      if (groups.has('view')) {
        await this.show();
        this.emit('graph');
      }
      if (groups.has('system')) {
        if (!(await this.build())) return;
      } else if (groups.has('forces') || groups.has('method')) await this.#sendSettings();
      if (look) this.viewer.lookFrom(look);
      await run?.(this);
      if (start) await this.run();
    });
    this.sidebar.renderPanel();
  }

  /** Put particles at the places in a text or a list. */
  async usePoints(points) {
    const list = typeof points === 'string' ? readPoints(points) : [...points];
    this.scene.points = list;
    this.scene.system.start = 'points';
    await this.reset();
    this.sidebar.renderPanel();
  }

  async points() {
    const r = await this.engine.send('points');
    return Array.from({ length: r.length / 3 }, (_, i) => [r[3 * i], r[3 * i + 1], r[3 * i + 2]]);
  }

  // -------------------------------------------------------- changes by hand

  /** Add, remove or move particles. A run goes on. what: one of the edits in js/worker.js */
  edit(what, details = {}) { return this.#byHand('edit', { what, ...details }); }

  undo() { return this.#byHand('undo'); }

  /** Reset then places as many particles as there are now. */
  async #byHand(command, details) {
    const done = await this.try(() => this.engine.send(command, details));
    for (const { system } of [this.scene, this.good].filter(Boolean)) if (['random', 'spiral'].includes(system.start)) system.particles = this.frame.status.N;
    return done;
  }

  /** A change that is part of a movement with the mouse: only the latest one counts while the worker is busy. */
  async drag(what, details, first) {
    const { dragged } = this;                              // if the first one was never sent, this one takes its place
    this.dragged = { what, ...details, part: !first && dragged?.part !== false };
    if (this.dragging) return;
    this.dragging = true;
    while (this.dragged) {
      const next = this.dragged;
      this.dragged = null;
      await this.try(() => this.engine.send('edit', next));
    }
    this.dragging = false;
  }

  removeSelected() {
    const ids = [...this.selection];
    return this.edit('remove', { ids });
  }

  // -------------------------------------------------------- chosen particles

  select(ids = []) {
    this.selection = new Set(ids);
    this.cap = null;
    if (this.frame) this.show();
    this.emit('selection');
  }

  /** Pick the scar that a particle belongs to, with the ring of the crystal around it. */
  async selectScar(id) {
    if (id < 0) return this.select();
    const cap = await this.engine.send('cap', { id });
    if (!cap.inside.length) {
      this.select([id]);
      return this.notice('This particle has six neighbours, and so have those around it. Pick a coloured one.');
    }
    this.select([...cap.inside, ...cap.border]);
    this.cap = { ...cap, charge: 6 - cap.sides };
    this.viewer.invalidate();
    this.emit('selection');
  }

  /** Turn the inside of the picked scar by a number of steps to the left. After one step the ring looks the same again. */
  turnScar(steps) {
    const { inside, border, sides } = this.cap;
    return this.edit('turn', { ids: inside, around: border, angle: (steps * 2 * Math.PI) / sides });
  }

  // ------------------------------------------------------------------ tools

  useTool(tool) {
    this.tool.cancel?.();
    this.tool = tool;
    this.viewer.invalidate();
    this.emit('tool');
    this.#showCaption();
  }

  paint(ink, viewer) {
    if (!this.tool.paint) return;
    ink.save();
    this.tool.paint(ink, viewer);
    ink.restore();
  }

  // --------------------------------------------------------------- messages

  /** A message over the picture; null takes it away. */
  notice(text, problem = false) {
    const box = $('notice');
    box.hidden = !text;
    box.classList.toggle('is-problem', problem);
    if (text) box.replaceChildren(h('span', {}, text), h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Close message', onclick: () => this.notice(null) }, '×'));
  }

  #showCaption() {
    const box = $('caption');
    box.hidden = !this.tool.help;
    if (this.tool.help) box.replaceChildren(h('strong', {}, this.tool.label), h('span', {}, this.tool.help));
  }

  // ----------------------------------------------------------------- export

  fileName(what, extension) { return `webthomson-${this.scene.system.surface}-${this.frame?.status.N ?? 0}-${what}.${extension}`; }

  /** factor: how many times more pixels than on screen */
  savePicture(factor = 1) {
    const { picture, ratio } = this.viewer.compose(factor);
    drawLegends(picture.getContext('2d'), this, picture, ratio);
    picture.toBlob((blob) => download(this.fileName('picture', 'png'), blob), 'image/png');
  }

  async saveParticles() {
    const table = await this.engine.send('table'), names = Object.keys(table);
    this.#saveTable('particles', names, table.id.map((_, i) => names.map((name) => (Number.isNaN(table[name][i]) ? '' : table[name][i]))));
  }

  /** Corners of all triangles, counterclockwise seen from outside */
  saveTriangles() {
    const { triangles } = this.frame.mesh;
    this.#saveTable('triangles', ['a', 'b', 'c'], Array.from({ length: triangles.length / 3 }, (_, f) => [...triangles.subarray(3 * f, 3 * f + 3)]));
  }

  /** The neighbours of each particle, in order around it */
  saveNeighbours() {
    const { start, neighbours } = this.frame.mesh;
    this.#saveTable('neighbours', ['id', 'neighbours'], Array.from({ length: start.length - 1 }, (_, i) => [i, [...neighbours.subarray(start[i], start[i + 1])].join(' ')]));
  }

  saveHistory() {
    const { rows } = this.history;
    if (rows.length) this.#saveTable('series', Object.keys(rows[0]), rows.map((row) => Object.values(row)));
  }

  #saveTable(what, names, rows) { download(this.fileName(what, 'csv'), `${[names, ...rows].map((row) => row.join(',')).join('\n')}\n`, 'text/csv'); }

  /** The scene with the particles where they are now */
  async present() {
    const scene = clone(this.scene);
    scene.points = (await this.points()).flat();
    scene.system.start = 'points';
    return { ...scene, id: 'free' };
  }

  setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('thomsonExplorer.theme', theme); } catch { /* storage can be switched off */ }
    $('themeToggleBtn').innerHTML = icon(theme === 'dark' ? 'theme-light' : 'theme-dark', 18);
    this.viewer.readTheme();
    this.#refresh();
  }
}
