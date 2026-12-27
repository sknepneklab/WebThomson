// The tabs of the side panel.

import { EXAMPLES } from '../../examples/index.js';
import { knownFor } from '../known.js';
import { REFERENCES } from '../references.js';
import { LIMITS, METHODS, icosahedral, onTorus } from '../scene.js';
import { QUANTITIES } from '../view/colour.js';
import { controls, live, metrics } from './controls.js';
import { download, energyText, format, h } from './dom.js';
import { GRAPHS, graphKey, graphsFor, histogram } from './graphs.js';

const button = (label, onclick, properties = {}) => h('button', { type: 'button', class: 'button', onclick, ...properties }, label);
const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const V = (n) => (n === 0 ? '−ln <i>r</i>' : `1/<i>r</i>${n === 1 ? '' : `<sup>${n}</sup>`}`);

export function panels(app) {
  const { slider, select, checkbox, choice, section } = controls(app);
  const help = (html) => h('p', { class: 'help-text', html });
  const status = (compute) => h('div', { class: 'model-status' }, live(app, () => (app.frame ? compute(app.frame.status) : '')));
  const rows = (...children) => h('div', { class: `action-row${children.length === 1 ? ' action-row--single' : ''}` }, ...children);

  /** The number of particles as it is now. Plus and minus change one; a number typed in starts again with as many. */
  function count() {
    const [least, most] = LIMITS.system.particles, now = () => app.frame?.status.N ?? app.scene.system.particles, ico = app.scene.system.start === 'icosahedral', own = app.scene.system.start === 'points';
    const field = h('input', { type: 'number', min: String(least), max: String(most), step: '1', readOnly: ico || own, 'aria-label': 'Number of particles' });
    const range = h('input', { type: 'range', min: '0', max: '1', step: '0.002', 'aria-label': 'Number of particles, slider' }), ratio = 4000 / least;
    const place = (value) => {
      const N = Math.round(Math.min(most, Math.max(least, value)));
      if (Number.isFinite(value) && N !== now()) {
        app.scene.system.particles = NaN;                 // so that it counts as a change
        app.change('system', 'particles', N);
      }
    };
    field.addEventListener('change', () => place(Number(field.value)));
    range.addEventListener('input', () => { field.value = String(Math.round(least * ratio ** Number(range.value))); });
    range.addEventListener('change', () => place(least * ratio ** Number(range.value)));
    const refresh = () => {
      if (!field.isConnected && field.used) return false;
      if (field.isConnected) field.used = true;
      if (document.activeElement !== field && document.activeElement !== range) {
        field.value = String(now());
        range.value = String(Math.log(now() / least) / Math.log(ratio));
      }
      return true;
    };
    refresh();
    app.live.add(refresh);
    return h('div', { class: 'control' }, h('div', { class: 'control__label' }, 'Number of particles ', h('i', {}, 'N')),
      h('div', { class: 'stepper' },
        button('−', () => app.edit('removeRandom'), { 'aria-label': 'Take out one particle at random', title: 'Take out one particle at random' }), field,
        button('+', () => app.edit('addRandom'), { 'aria-label': 'Add one particle at random', title: 'Add one particle at random' })),
      !(ico || own) && range,
      help(ico || own ? '− and + take out or add a particle at random.' : '− and + take out or add a particle at random and keep the others. The slider and the field start again with a new number.'));
  }

  // ---------------------------------------------------------------- System
  function system(panel) {
    const { system: s, forces: f } = app.scene, torus = onTorus(app.scene), N = () => app.frame?.status.N ?? 0;
    panel.append(
      section('Surface',
        choice('system', 'surface', 'Particles live on', [['sphere', 'A sphere'], ['torus', 'A torus']]),
        torus && slider('system', 'ratio', 'Ratio <i>R</i> / <i>r</i>', { min: 1.05, max: 6, step: 0.01, onRelease: true, hint: '<i>R</i> is the radius of the ring and <i>r</i> that of the tube.' })),
      section('Particles',
        count(),
        select('system', 'start', 'Start', [['random', 'At random'], ['spiral', 'On a spiral'], ...(torus ? [] : [['icosahedral', 'Icosahedral (m, n)']]), ...(app.scene.points.length ? [['points', 'My own points']] : [])]),
        s.start === 'spiral' && slider('system', 'twist', 'Twist of the spiral', { min: 0, max: 3, step: 0.01, onRelease: true, hint: torus ? 'How often it goes around the tube.' : 'At 1 the points are spread evenly.' }),
        s.start === 'icosahedral' && [
          slider('system', 'm', '<i>m</i>', { min: 0, max: 20, step: 1, onRelease: true }), slider('system', 'n', '<i>n</i>', { min: 0, max: 20, step: 1, onRelease: true }),
          help(`Twelve fives, and from one to the next it is ${s.m} steps along the lattice and ${s.n} after a turn by 60°. This makes 10(<i>m</i>² + <i>mn</i> + <i>n</i>²) + 2 = ${icosahedral(s.m, s.n)} particles.`)],
        rows(button(s.start === 'random' ? 'Place them anew' : 'Start again', () => app.again()))),
      section('Change the crystal',
        help('On the picture: hold <b>Shift</b> and click to add a particle, or <b>Ctrl</b> and click to take one out. The tools at the right do the same with one click. All this works while a method runs.'),
        rows(button('Add to all edges', () => app.edit('midpoints'), { title: 'A particle in the middle of every edge of the triangulation' }),
          button('Add to all faces', () => app.edit('centres'), { title: 'A particle in the middle of every triangle' }),
          button('Take out selected', () => app.removeSelected()), button('Undo', () => app.undo(), { title: 'Take back the last change (U)' })),
        h('p', { class: 'help-text' }, live(app, () => (N() ? `Adding to all edges makes ${N() + 3 * (N() - (torus ? 0 : 2))} particles, and to all faces ${N() + 2 * (N() - (torus ? 0 : 2))}.` : '')))),
      section('Forces',
        slider('forces', 'power', 'Exponent <i>n</i>', { min: 0, max: 12, step: 1 }),
        h('p', { class: 'equation', html: `<i>V</i>(<i>r</i>) = ${V(f.power)}` }),
        help(f.power === 1 ? 'The Coulomb energy of equal charges. This is Thomson’s problem.' : f.power === 0 ? 'Charges in two dimensions, or vortices. For the sphere, this is Whyte’s problem.' : f.power < 3 ? 'A long-range force.' : 'The larger the exponent, the more only the neighbours count. For very large ones this becomes the packing of hard discs.'),
        help('<i>r</i> is the straight distance through space, not along the surface.')));
  }

  // ---------------------------------------------------------------- Method
  function method(panel) {
    const { method: m, forces: f } = app.scene, about = METHODS[m.name], is = (...names) => names.includes(m.name);
    const rule = checkbox('method', 'automatic', is('basin') ? 'Adapt the shake' : is('montecarlo', 'discs') ? 'Adapt the displacement' : 'Adapt the step');
    const details = {
      step: 'step', movement: 'displacement', acceptance: 'accepted', disc: 'size of the discs', hops: 'hops', shake: 'shake', lowest: 'lowest', generation: 'generation', tried: 'crystals tried',
    };
    const show = (key, value) => (['hops', 'generation', 'tried'].includes(key) ? String(value) : key === 'acceptance' ? `${(100 * value).toFixed(0)}%` : key === 'lowest' ? energyText({ energy: value }) : format(value));
    panel.append(
      section('Method',
        select('method', 'name', 'How to arrange the particles', Object.entries(METHODS).map(([key, { label, group }]) => [key, label, group])),
        help(about.text),
        is('relax', 'thermal', 'local', 'springs') && slider('method', 'step', 'Step', { min: 0.01, max: 100, log: true }),
        is('relax', 'local', 'springs', 'montecarlo', 'discs', 'basin') && rule,
        is('local') && slider('method', 'degree', 'Reach of the forces, in steps along the triangulation', { min: 1, max: 6, step: 1 }),
        is('montecarlo', 'thermal', 'basin') && slider('method', 'temperature', 'Temperature <i>T</i>', { min: 0.0001, max: 1, log: true, hint: is('basin')
          ? 'Decides how much higher a minimum may be to go on from there. The unit is the energy of two neighbours.'
          : 'In units of the energy of two neighbours. A flat crystal of charges melts at about 0.014.' }),
        is('montecarlo', 'discs') && slider('method', 'movement', 'Largest displacement', { min: 0.001, max: 1, log: true, hint: 'In units of the distance between neighbours.' }),
        is('discs') && slider('method', 'growth', 'Chance to grow after each sweep', { min: 0.001, max: 1, log: true, hint: 'Fast growth jams the discs early.' }),
        is('basin') && [
          select('method', 'moves', 'How to change the crystal', [['mixed', 'All three in turn'], ['shake', 'Shake all particles'], ['jump', 'Move a few to where there is room'], ['twist', onTorus(app.scene) ? 'Turn half of the torus' : 'Turn a cap of the sphere']]),
          ['mixed', 'shake'].includes(m.moves) && slider('method', 'shake', 'Shake', { min: 0.02, max: 1.5, step: 0.01, hint: 'Largest displacement, in units of the distance between neighbours.' })],
        is('genetic') && [slider('method', 'colony', 'Crystals in the colony', { min: 2, max: 20, step: 1 }), slider('method', 'generations', 'Generations', { min: 1, max: 100, step: 1 })],
        about.search && checkbox('method', 'watch', 'Show what it is trying'),
        about.minimises && slider('method', 'tolerance', 'Stop when the largest force is below', { min: 1e-12, max: 1e-2, log: true, hint: 'In units of the force between two neighbours.' })),
      section('Now',
        status((s) => (s.message ? s.message : app.running ? 'Running …' : 'Press Run to start.')),
        h('p', { class: 'help-text' }, live(app, () => Object.entries(app.frame?.status.method ?? {}).filter(([key, value]) => details[key] && Number.isFinite(value)).map(([key, value]) => `${details[key]} ${show(key, value)}`).join(', ')))),
      section('Speed',
        slider('method', 'speed', 'Steps per frame', { min: 1, max: 5000, log: true, hint: 'How fast it runs on screen. A frame never takes much longer than 40 ms.' }),
        select('forces', 'sums', 'Sums over all pairs', [['automatic', 'As it suits the number of particles'], ['exact', 'Exact'], ['tree', 'Tree of Barnes and Hut']]),
        f.sums !== 'exact' && slider('forces', 'theta', 'Opening angle of the tree', { min: 0.1, max: 1, step: 0.05, hint: 'Particles that are close together and far away count as one. The smaller the angle, the more exact.' }),
        f.sums === 'automatic' && help('Above 4000 particles the tree is used until it does not lead any further, and then exact sums.'),
        status((s) => (s.approximate ? 'Energies and forces are approximate at the moment.' : 'Energies and forces are exact.'))));
  }

  // --------------------------------------------------------------- Display
  function display(panel) {
    const { view } = app.scene, percent = { min: 0, max: 1, step: 0.01 };
    const hold = (part) => {
      const box = h('input', { type: 'checkbox', onchange: () => app.hold(part, box.checked) });
      box.checked = app.viewer.scales[part].held;
      return h('label', { class: 'checkbox' }, box, 'Keep the present colour range');
    };
    const quantities = Object.entries(QUANTITIES).map(([key, q]) => [key, q.label]), scaled = (name) => QUANTITIES[name] && !QUANTITIES[name].kinds;
    const from = (name, label) => button(label, () => app.viewer.lookFrom(name));
    panel.append(
      section('Particles',
        select('view', 'colour', 'Colour by', [['plain', 'Plain'], ...quantities]),
        view.colour === 'neighbours' && choice('view', 'sixes', 'Particles with six neighbours', [['small', 'Small'], ['full', 'Full size'], ['none', 'Hidden']]),
        slider('view', 'size', 'Size', { min: 0.2, max: 2.5, step: 0.05 }),
        select('view', 'labels', 'Labels', [['none', 'None'], ['index', 'Numbers of the particles'], ['neighbours', 'Numbers of neighbours']]),
        scaled(view.colour) && hold('balls')),
      section('Lattice',
        checkbox('view', 'mesh', 'Triangulation'),
        checkbox('view', 'dual', 'Cells (the dual of the triangulation)')),
      section('Surface',
        select('view', 'skin', 'Colour by', [['plain', 'Plain'], ...quantities]),
        view.skin !== 'plain' && choice('view', 'cells', 'Coloured as', [['triangles', 'Smooth triangles'], ['cells', 'Cells']]),
        scaled(view.skin) && hold('skin'),
        slider('view', 'surface', 'Opacity', { ...percent, hint: 'Below 1 the far side shines through.' })),
      section('View',
        h('div', { class: 'control' }, h('div', { class: 'control__label' }, 'Look from'), rows(from('top', 'The top'), from('front', 'The front'), from('side', 'The side'), from('slanted', 'Above and aside'))),
        checkbox('view', 'spin', 'Turn slowly'),
        checkbox('view', 'perspective', 'Perspective'),
        slider('view', 'fog', 'Fade with distance', percent),
        (scaled(view.colour) || scaled(view.skin)) && select('view', 'map', 'Colours for amounts', [['viridis', 'Viridis'], ['blues', 'Blues']]),
        select('view', 'background', 'Background', [['paper', 'Paper'], ['white', 'White'], ['black', 'Black']])),
      section('Graph on the picture', select('view', 'graph', 'Show', [['none', 'None'], ...Object.entries(GRAPHS).filter(([key, g]) => !g.needs || g.needs(app.scene) || key === view.graph).map(([key, g]) => [key, g.label])])));
  }

  // -------------------------------------------------------------- Analysis
  function analysis(panel) {
    const now = (read) => () => (app.frame ? read(app.frame.status) : NaN), known = (s) => knownFor(app.scene, s.N), torus = onTorus(app.scene);
    panel.append(
      h('section', { class: 'panel-section' }, h('h2', {}, 'Energy'), metrics(app, [
        ['Energy <i>E</i>', now((s) => energyText(s))],
        ['Per particle', now((s) => energyText({ energy: s.energy / s.N, approximate: s.approximate }))],
        ['Lowest seen here', now((s) => energyText({ energy: s.lowest }))],
        ['Lowest known', now((s) => (known(s) === undefined ? '—' : energyText({ energy: known(s) })))],
        ['Above the lowest known', now((s) => (known(s) === undefined || s.approximate ? '—' : format(s.energy - known(s))))],
      ]), h('div', { class: 'action-row action-row--single' }, button('Show the lowest seen here', () => app.edit('lowest'))),
      help('“Here” means since you opened the page, for the same surface, forces and number of particles. The lowest known energies are for charges on a sphere, from Wales and co-workers. See the Credits tab.')),
      h('section', { class: 'panel-section' }, h('h2', {}, 'Defects'), metrics(app, [
        ...['4 or fewer', '5', '6', '7', '8 or more'].map((name, k) => [`With ${name} neighbours`, now((s) => (s.complete ? String(s.counts[k]) : '—'))]),
        ['Connected groups of defects', now((s) => (s.complete ? String(s.scars) : '—'))],
        ['Total charge Σ(6 − <i>z</i>)', now((s) => (s.complete ? String(s.charge) : '—'))],
      ]), help(torus ? 'On a torus the total charge is always 0.' : 'On a sphere the total charge is always 12, whatever the particles do. This follows from Euler’s formula.')),
      h('section', { class: 'panel-section' }, h('h2', {}, 'Forces and distances'), metrics(app, [
        ['Largest force', now((s) => s.largest)], ['Typical force (r.m.s.)', now((s) => s.typical)],
        ['Smallest distance', now((s) => s.closest.toFixed(6))], ['Distance in a perfect lattice', now((s) => s.spacing.toFixed(6))], ['Covered by discs of that size', now((s) => `${(100 * s.covered).toFixed(2)}%`)],
      ]), help('Forces along the surface, in units of the force between two neighbours.')));

    // Filled at once, because no new frame comes while the run is paused
    const show = (element, refresh) => {
      app.shownGraphs.add({ element, refresh });
      refresh();
    };
    const bars = histogram(app), { view } = app.scene, shown = QUANTITIES[view.skin] ?? QUANTITIES[view.colour];
    panel.append(h('section', { class: 'panel-section' }, h('h2', {}, `Distribution: ${(shown?.label ?? 'nothing chosen').toLowerCase()}`), shown ? bars.element : help('Colour the particles or the surface by a quantity on the Display tab to see how it is distributed.')));
    if (shown) show(bars.element, () => bars.fill());
    for (const [, spec] of graphsFor(app.scene)) {
      const graph = spec.make();
      panel.append(h('section', { class: 'panel-section' }, h('h2', {}, spec.label), graph.element, graphKey(spec)));
      show(graph.element, () => spec.fill(graph, app));
    }
  }

  // ---------------------------------------------------------------- Export
  function exporting(panel) {
    const message = h('p', { class: 'help-text', role: 'status' });
    const attempt = async (action) => {
      message.textContent = '';
      try { await action(); } catch (error) { message.textContent = `Not used. ${error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message}`; }
    };
    const input = h('input', {
      type: 'file', accept: 'application/json,.json', hidden: true,
      onchange: () => attempt(async () => {
        const file = input.files[0];
        input.value = '';
        if (file) await app.loadScene(JSON.parse(await file.text()));
      }),
    });
    const text = h('textarea', { 'aria-label': 'Coordinates of the particles', spellcheck: 'false', placeholder: 'x y z for every particle' });
    const present = async () => (await app.points()).map((p) => p.map((x) => x.toFixed(15)).join(' ')).join('\n');
    const group = (title, about, ...children) => h('section', { class: 'panel-section' }, h('h2', {}, title), h('p', { class: 'panel-section__desc' }, about), h('div', { class: 'action-row' }, ...children));
    panel.append(...[
      group('Picture', 'What is on screen, as a PNG file. The large one has three times as many pixels in each direction, for print.', button('Save picture', () => app.savePicture()), button('Large picture', () => app.savePicture(3))),
      group('Points', 'Coordinates of all particles. You can change them here, or paste your own: three numbers for each. They are put onto the surface.',
        button('Show the points', async () => { text.value = await present(); }), button('Use these points', () => attempt(() => app.usePoints(text.value))), button('Save as a file', async () => download(app.fileName('points', 'txt'), `${await present()}\n`))),
      text, message, input,
      group('Tables', 'In CSV format: all particles with their energy, strain and neighbours, the triangles, the neighbours of each particle, or the course of the run.',
        button('Particles', () => app.saveParticles()), button('Triangles', () => app.saveTriangles()), button('Neighbours', () => app.saveNeighbours()), button('Course of the run', () => app.saveHistory())),
      group('Everything', 'All settings and the particles as they are now, as a JSON file that this page can load again. Nothing is stored on a server.',
        button('Save everything', async () => download(app.fileName('scene', 'json'), JSON.stringify(await app.present(), null, 1), 'application/json')), button('Load', () => input.click())),
    ]);
  }

  // ----------------------------------------------------------------- Guide
  const rich = (tag, html, properties = {}) => h(tag, { ...properties, html });

  function guide(panel) {
    const example = EXAMPLES.find((e) => e.id === app.scene.id);
    if (example) {
      const { intro, sections, references = [] } = example.guide;
      panel.append(h('section', { class: 'panel-section guide' },
        h('h2', {}, example.label), rich('p', intro),
        ...sections.flatMap((s) => [
          h('h3', {}, s.title),
          ...(s.body ?? []).map((text) => rich('p', text)),
          s.tries && h('div', { class: 'tries' }, ...s.tries.map((t) => button(t.label, () => app.attempt(t)))),
          s.list && h('ul', {}, ...s.list.map((text) => rich('li', text))),
        ])));
      if (references.length) panel.append(sources('Further reading', references));
    }
    panel.append(h('section', { class: 'panel-section guide' },
      h('h2', {}, 'With the mouse'),
      h('ul', {}, ...[
        '<b>Drag</b> to turn the picture, <b>wheel</b> or right button to zoom, <b>Shift + drag</b> to move it.',
        '<b>Shift + click</b> on the surface adds a particle.',
        '<b>Ctrl + click</b> on a particle takes it out.',
        '<b>Shift + Ctrl + drag</b> moves a particle.',
        '<b>Click</b> selects a particle, and <b>double click</b> the scar it belongs to. A scar can then be turned.',
        'The tools at the right do the same without keys, also on a touch screen.',
      ].map((text) => rich('li', text))),
      rich('p', 'All of this works while a method runs, so you can watch the crystal find its new shape. Keys: space runs or pauses, U takes back the last change, 0 shows everything.'),
      h('h2', { style: 'margin-top: 18px' }, 'The problem'),
      rich('p', 'Particles that push each other away live on a sphere or a torus. What arrangement has the lowest energy? In 1904 J. J. Thomson asked this about electrons on a sphere, as a model of the atom.'),
      rich('p', '<i>E</i> = Σ<sub><i>i</i>&lt;<i>j</i></sub> 1 / |<b>r</b><sub><i>i</i></sub> − <b>r</b><sub><i>j</i></sub>|<sup><i>n</i></sup>', { class: 'equation' }),
      rich('p', 'On a plane they form a triangular lattice, where everybody has six neighbours. This lattice cannot cover a sphere. Neighbours are found from the <b>Delaunay triangulation</b>, and a particle with <i>z</i> neighbours has the charge 6 − <i>z</i>.'),
      rich('p', 'Euler’s formula says that all charges on a sphere add up to 12. So there are always at least twelve particles with five neighbours, or something that makes up for them. On a torus the sum is 0.'),
      h('h3', {}, 'Colours'),
      rich('p', 'As in the original applet, particles with <b>five</b> neighbours are red, with <b>seven</b> yellow, with <b>four</b> green, and with <b>eight</b> purple.'),
      h('h3', {}, 'What the measures mean'),
      rich('p', 'The <b>energy of a particle</b> is the sum over all pairs it belongs to. The <b>strain</b> compares the edges of a particle with those of a perfect lattice: it is the sum of (<i>l</i>/<i>a</i> − 1)², where <i>a</i> is the edge if all triangles were equal. The <b>charge of a scar</b> is the sum of all charges in a connected group of defects.')));
    panel.append(sources('About the problem', ['thomson1904', 'bowick2002', 'bausch2003', 'wales2006']));
  }

  function sources(title, keys) {
    return h('section', { class: 'panel-section' }, h('h2', {}, title), h('ul', { class: 'sources' },
      ...keys.map((key) => { const [text, doi] = REFERENCES[key];  return h('li', {}, `${text}. `, doi && link(`https://doi.org/${doi}`, `doi:${doi}`)); })));
  }

  // --------------------------------------------------------------- Credits
  function credits(panel) {
    panel.append(h('section', { class: 'panel-section guide' }, h('h2', {}, 'The original'),
      h('p', {}, 'This page is a new version of the ', h('b', {}, 'Thomson Applet'), ' by ', h('b', {}, 'Cris Cecka'), ', the primary author. ', link('https://github.com/ccecka/Thomson', 'Its Java code is on GitHub.')),
      h('p', {}, 'The methods, the way to change a crystal with the mouse, the colours of the defects and many of the things to try come from there.'),
      h('p', {}, 'Contributors to the applet and its web pages were ', h('b', {}, 'Mark Bowick'), ', ', h('b', {}, 'Luca Giomi'), ', ', h('b', {}, 'Alan Middleton'), ' (scars and the caps around them, with Cris Cecka), ', h('b', {}, 'Kevin Zielnicki'), ' (editor and database of caps) and ', h('b', {}, 'Jimmy Zhu'), ' (Barnes–Hut tree). The work was supported by NSF Grant ITR/DMR-0219292.')),
    h('section', { class: 'panel-section guide' }, h('h2', {}, 'This version'),
      h('p', {}, h('b', {}, 'Rastko Sknepnek'), h('br'), 'University of Dundee'),
      h('p', {}, 'The engine has been written anew in C++ and runs in your browser as WebAssembly. FIRE and basin hopping are new, and so is the drawing with WebGL. The construction from caps is not here, because it needs the database. The look of the page is that of Vertex Model Explorer and SAMoS Explorer.'),
      h('p', {}, link('https://github.com/sknepneklab/WebThomson', 'Its code is on GitHub'), ' under the MIT licence. The licence does not cover the original.')),
    h('section', { class: 'panel-section guide' }, h('h2', {}, 'Lowest known energies'),
      h('p', {}, 'From the table by David Wales and Sidika Ulker in the ', link('https://www-wales.ch.cam.ac.uk/~wales/CCD/Thomson/table.html', 'Cambridge Cluster Database'), ', and for the smallest and a few large systems from ', link('https://en.wikipedia.org/wiki/Thomson_problem', 'Wikipedia'), ' (CC BY-SA 4.0).')),
    sources('Methods', ['bitzek2006', 'guenole2020', 'wales1997', 'deaven1995', 'metropolis1953', 'krauth2002', 'barnes1986', 'caspar1962', 'saff1997']));
  }

  return [
    { id: 'guide', label: 'Guide', icon: 'notes', render: guide },
    { id: 'system', label: 'System', icon: 'system', render: system },
    { id: 'method', label: 'Method', icon: 'parameters', render: method },
    { id: 'display', label: 'Display', icon: 'visualisation', render: display },
    { id: 'analysis', label: 'Analysis', icon: 'analysis', render: analysis },
    { id: 'export', label: 'Export', icon: 'export', render: exporting },
    { id: 'credits', label: 'Credits', icon: 'credits', render: credits },
  ];
}
