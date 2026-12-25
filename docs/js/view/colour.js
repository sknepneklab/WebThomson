// Turning numbers into colours.
//
// The number of neighbours has the colours of the original applet: red for five, yellow for seven, green for four, and
// purple for eight. Six is the usual number and stays in the background. Everything else uses a ramp of colours.

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
export const pack = (r, g, b, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
export const unpack = (c) => `rgb(${c & 255}, ${(c >> 8) & 255}, ${(c >> 16) & 255})`;

const RAMPS = {
  viridis: ['#440154', '#482878', '#3e4a89', '#31688e', '#26828e', '#1f9e89', '#35b779', '#6dcd59', '#b4de2c', '#fde725'],
  blues: ['#e3effa', '#b6d5f8', '#84b9f3', '#519ced', '#257de0', '#1b64be', '#0f4a96', '#0b2f63'],
  diverging: ['#2166ac', '#4393c3', '#92c5de', '#d1e5f0', '#f7f7f2', '#fddbc7', '#f4a582', '#d6604d', '#b2182b'],
};
const DARK = {
  blues: ['#1b2a40', '#1d4370', '#1f5ea3', '#2f7dcc', '#5597dd', '#86b8ec', '#bcd9f7', '#e8f3fd'],
  diverging: ['#7db8ea', '#5a93c8', '#47709a', '#3f5270', '#3a3f4a', '#6b4a4c', '#9c5550', '#cf6558', '#f2806e'],
};

// Neighbours: 4, 5, 6, 7, 8 and any other number. skin: the same for faces, where six should not stand out either.
const DEFECTS = {
  light: { ball: ['#2a9d5c', '#d3352b', '#7d93ab', '#e8ad12', '#a8329b', '#1a1f2e'], six: '#dfe4e8' },
  dark: { ball: ['#4ec283', '#f0604c', '#7e95b0', '#f4c53f', '#d765c8', '#f2efe6'], six: '#39455a' },
};
export const NEIGHBOURS = ['4', '5', '6', '7', '8', 'other'];
export const kindOf = (z) => (z >= 4 && z <= 8 ? z - 4 : 5);
export function defectColours(dark, skin = false) {
  const { ball, six } = DEFECTS[dark ? 'dark' : 'light'];
  return ball.map((c, k) => pack(...hex(skin && k === 2 ? six : c)));
}

function table(stops) {
  const rgb = stops.map(hex), out = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const u = (i / 255) * (rgb.length - 1), k = Math.min(rgb.length - 2, Math.floor(u)), f = u - k;
    out[i] = pack(...rgb[k].map((v, c) => Math.round(v + f * (rgb[k + 1][c] - v))));
  }
  return out;
}
const tables = new Map();
function ramp(name, dark) {
  const key = `${name}:${dark}`;
  if (!tables.has(key)) tables.set(key, table((dark && DARK[name]) || RAMPS[name]));
  return tables.get(key);
}

// zero: the scale starts at 0. centre: the value in the middle of a scale with two hues.
export const QUANTITIES = {
  neighbours: { label: 'Number of neighbours', kinds: true },
  energy: { label: 'Energy of a particle' },
  strain: { label: 'Strain of the lattice', zero: true },
  force: { label: 'Force along the surface', zero: true },
  distance: { label: 'Distance to the closest' },
  scar: { label: 'Charge of the scar', centre: 0 },
};

/** A colour scale that adapts to the data, or stays put while it is held. */
export class ColourScale {
  constructor() {
    this.reset();
    this.held = false;
  }

  reset() {
    this.low = this.high = NaN;
    this.quantity = null;
  }

  /** Find the range that covers all but the most extreme few values. */
  adapt(values, quantity, map, dark) {
    if (quantity !== this.quantity) this.reset();          // the old range means nothing for another quantity
    this.quantity = quantity;
    this.table = quantity.kinds ? null : ramp(quantity.centre !== undefined ? 'diverging' : map, dark);
    if (quantity.kinds || (this.held && Number.isFinite(this.low))) return;
    if (quantity.centre !== undefined) {
      const far = Math.max(1, values.reduce((a, v) => Math.max(a, Math.abs(v)), 0));
      [this.low, this.high] = [-far, far];
      return;
    }
    const sorted = Float32Array.from(values).filter(Number.isFinite).sort();
    if (!sorted.length) return;
    const at = (q) => sorted[Math.round(q * (sorted.length - 1))];
    let low = quantity.zero ? 0 : at(0.01), high = at(0.99);
    if (!(high - low > 1e-5 * Math.abs(high))) {              // nothing but rounding errors
      high = low + Math.max(1e-6, 0.01 * Math.abs(low));
      if (!quantity.zero) low -= high - low;
    }
    const width = this.high - this.low, near = Math.abs(low - this.low) + Math.abs(high - this.high) < 2 * width, f = near ? 0.15 : 1;
    this.low = Number.isFinite(this.low) ? this.low + f * (low - this.low) : low;
    this.high = Number.isFinite(this.high) ? this.high + f * (high - this.high) : high;
  }

  colour(value) {
    if (!Number.isFinite(value)) return pack(150, 150, 150);
    return this.table[Math.max(0, Math.min(255, Math.round((255 * (value - this.low)) / (this.high - this.low)))) || 0];
  }
}
