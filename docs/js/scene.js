// A scene is everything needed to set up the page: system, forces, method, view.
// Examples, saved files and the page itself all use this one format.
//
// The sphere has the radius 1. The torus has the radius 1 from its middle to the middle of the tube. Temperatures and
// distances of the methods are in units that follow from two neighbours in a perfect lattice, see notes/how-it-works.md.

export const FORMAT = 'webthomson-scene';
export const VERSION = 1;

export function defaultScene() {
  return {
    format: FORMAT,
    version: VERSION,
    id: 'free',
    label: 'Free exploration',
    // points: coordinates of all particles, one after the other, for start = 'points'
    points: [],
    system: { surface: 'sphere', ratio: 1.414, particles: 378, start: 'random', seed: 1, twist: 1, m: 6, n: 0 },
    // V = 1 / r^power, or -ln r for 0. sums: every pair, or groups of far particles as one (theta: how large they may look)
    forces: { power: 1, sums: 'automatic', theta: 0.5 },
    method: {
      name: 'fire', speed: 2, tolerance: 1e-10, step: 1, automatic: true, temperature: 0.01, movement: 0.1, degree: 2, growth: 0.05,
      moves: 'mixed', shake: 0.4, colony: 6, generations: 20, watch: false,
    },
    view: {
      colour: 'neighbours', map: 'viridis', size: 1, sixes: 'small', mesh: true, dual: false, skin: 'plain', cells: 'triangles',
      surface: 1, fog: 0.25, perspective: true, spin: false, labels: 'none', graph: 'none', background: 'paper',
    },
  };
}

// Limits of every number. The controls use them, and so does the check of a loaded file.
export const LIMITS = {
  system: { ratio: [1.05, 20], particles: [2, 20000], seed: [0, 1000000], twist: [0, 10], m: [0, 44], n: [0, 44] },
  forces: { power: [0, 12], theta: [0.1, 1] },
  method: {
    speed: [1, 5000], tolerance: [1e-13, 0.1], step: [0.0001, 1000], temperature: [0, 1000], movement: [0.000001, 2], degree: [1, 6], growth: [0, 1],
    shake: [0.01, 2], colony: [2, 50], generations: [1, 1000],
  },
  view: { size: [0.2, 3], surface: [0, 1], fog: [0, 1] },
};
const WHOLE = { system: ['particles', 'seed', 'm', 'n'], forces: ['power'], method: ['speed', 'degree', 'colony', 'generations'] };

// text: what it does. speed: usual number of steps per frame. torus: does it work there? watch: it can show what it is trying.
export const METHODS = {
  fire: { label: 'FIRE', group: 'To the next minimum', speed: 2, minimises: true, text: 'Slides downhill, and faster as long as it goes down. The quickest way to the next minimum.' },
  relax: { label: 'Relaxation', group: 'To the next minimum', speed: 5, minimises: true, text: 'Moves every particle along its force. This is the main method of the original applet, with its rule for the length of the step.' },
  local: { label: 'Local relaxation', group: 'To the next minimum', speed: 2, minimises: true, text: 'Like relaxation, but particles feel only those a few steps away along the triangulation. Quick to repair a crystal with one more or one less particle. The result is not a minimum of the full energy.' },
  springs: { label: 'Springs', group: 'To the next minimum', speed: 5, minimises: true, text: 'Forgets the forces and makes all edges of the triangulation equally long, as if they were springs. The triangulation stays as it is.' },
  montecarlo: { label: 'Monte Carlo', group: 'With temperature', speed: 5, text: 'Moves one particle after the other by a small random distance, and accepts or rejects the move by the rule of Metropolis. This is a crystal at a temperature.' },
  thermal: { label: 'Relaxation with noise', group: 'With temperature', speed: 5, text: 'A step downhill, and then a random one that is accepted or not at the given temperature.' },
  discs: { label: 'Hard discs', group: 'With temperature', speed: 50, text: 'Discs move at random and grow whenever there is room, until they are jammed. This looks for the best packing, not for the lowest energy.' },
  basin: { label: 'Basin hopping', group: 'To the lowest energy', speed: 1000, search: true, text: 'Changes the crystal, slides to the next minimum, and keeps it or goes back by the rule of Metropolis. The best way to very low energies.' },
  genetic: { label: 'Genetic algorithm', group: 'To the lowest energy', speed: 1000, search: true, text: 'Cuts two crystals in half and joins the halves. The children relax, and the best of all live on.' },
};

const CHOICES = {
  system: { surface: ['sphere', 'torus'], start: ['random', 'spiral', 'icosahedral', 'points'] },
  forces: { sums: ['automatic', 'exact', 'tree'] },
  method: { name: Object.keys(METHODS), moves: ['mixed', 'shake', 'jump', 'twist'] },
  view: {
    colour: ['neighbours', 'plain', 'energy', 'strain', 'force', 'distance', 'scar'], map: ['viridis', 'blues'], sixes: ['small', 'full', 'none'],
    skin: ['plain', 'neighbours', 'energy', 'strain', 'force', 'distance', 'scar'], cells: ['triangles', 'cells'], labels: ['none', 'index', 'neighbours'],
    graph: ['none', 'energy', 'excess', 'force', 'search', 'defects', 'closest'], background: ['paper', 'white', 'black'],
  },
};

export const GROUPS = ['system', 'forces', 'method', 'view'];
export const clone = (value) => JSON.parse(JSON.stringify(value));

/** Fill a partial scene up with defaults and check it. Throws with a reason the user can read. */
export function readScene(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('This file does not contain a scene.');
  if (source.format !== FORMAT) throw new Error(`This is not a ${FORMAT} file.`);
  if (source.version !== VERSION) throw new Error(`Version ${source.version} of the scene format is not supported.`);
  const scene = defaultScene();
  for (const key of ['id', 'label']) if (typeof source[key] === 'string') scene[key] = source[key].slice(0, 120);
  if (source.points !== undefined) {
    const { points } = source;
    if (!Array.isArray(points) || points.length % 3 || points.length > 3 * LIMITS.system.particles[1] || !points.every(Number.isFinite)) throw new Error('"points" must be a list of numbers, three for every particle.');
    scene.points = [...points];
  }
  for (const group of GROUPS) {
    const given = source[group] ?? {};
    if (typeof given !== 'object') throw new Error(`"${group}" is not a group of settings.`);
    for (const [key, value] of Object.entries(given)) {
      if (!Object.hasOwn(scene[group], key)) throw new Error(`Unknown setting: ${group}.${key}`);
      const expected = typeof scene[group][key];
      if (typeof value !== expected) throw new Error(`${group}.${key} should be a ${expected}.`);
      const limits = LIMITS[group]?.[key];
      if (limits && !(value >= limits[0] && value <= limits[1])) throw new Error(`${group}.${key} must be between ${limits[0]} and ${limits[1]}.`);
      if (WHOLE[group]?.includes(key) && !Number.isInteger(value)) throw new Error(`${group}.${key} must be a whole number.`);
      const choices = CHOICES[group]?.[key];
      if (choices && !choices.includes(value)) throw new Error(`${group}.${key} must be one of: ${choices.join(', ')}.`);
      scene[group][key] = value;
    }
  }
  if (scene.system.start === 'icosahedral' && scene.system.m + scene.system.n === 0) throw new Error('m and n cannot both be 0.');
  if (scene.system.start === 'points' && scene.points.length < 6) throw new Error('There have to be at least two points.');
  return scene;
}

// What a scene means

export const onTorus = ({ system }) => system.surface === 'torus';
export const minimises = ({ method }) => !!METHODS[method.name].minimises;
export const searches = ({ method }) => !!METHODS[method.name].search;
/** Number of particles of the icosahedral configuration (m, n) */
export const icosahedral = (m, n) => 10 * (m * m + m * n + n * n) + 2;

/** Read a list of points as text: three numbers for each, separated by anything. */
export function readPoints(text) {
  const words = text.replace(/[[\](){};,]/g, ' ').split(/\s+/).filter(Boolean), numbers = words.map(Number);
  const bad = numbers.findIndex((x) => !Number.isFinite(x));
  if (bad >= 0) throw new Error(`“${words[bad].slice(0, 20)}” is not a number.`);
  if (numbers.length % 3) throw new Error(`${numbers.length} numbers cannot be coordinates: there have to be three for each particle.`);
  if (numbers.length < 6) throw new Error('There have to be at least two points.');
  if (numbers.length > 3 * LIMITS.system.particles[1]) throw new Error(`These are more than ${LIMITS.system.particles[1]} particles.`);
  return numbers;
}
