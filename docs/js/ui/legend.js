// What the colours mean, on the picture and in an exported one.

import { knownFor } from '../known.js';
import { METHODS, minimises } from '../scene.js';
import { NEIGHBOURS, QUANTITIES, unpack } from '../view/colour.js';
import { $, energyText, format, h } from './dom.js';

/** Scales in use: [{ title, swatches: [[colour, name]] } or { title, scale }] */
function active(app) {
  const { viewer, scene: { view } } = app, list = [], parts = view.colour === view.skin && view.colour !== 'neighbours' ? ['skin'] : ['balls', 'skin'];
  for (const part of parts) {
    const { quantity } = viewer.scales[part], name = part === 'skin' ? view.skin : view.colour;
    if (!quantity || quantity !== QUANTITIES[name]) continue;
    const title = `${quantity.label}${parts.length === 2 && viewer.scales.skin.quantity && viewer.scales.balls.quantity && view.skin !== view.colour ? (part === 'skin' ? ' (surface)' : ' (balls)') : ''}`;
    if (!quantity.kinds) list.push({ title, scale: viewer.scales[part] });
    else if (part === 'balls' || view.colour !== 'neighbours') {
      const colours = viewer.theme[part === 'skin' ? 'faces' : 'balls'], { mesh } = app.frame, others = mesh.start.some((s, i) => i > 0 && (s - mesh.start[i - 1] < 4 || s - mesh.start[i - 1] > 8));
      list.push({ title, swatches: NEIGHBOURS.map((text, k) => [colours[k], text]).filter(([, text]) => text !== 'other' || others) });
    }
  }
  return list;
}

const gradient = (colours) => `linear-gradient(to right, ${Array.from({ length: 17 }, (_, i) => unpack(colours[Math.min(255, i * 16)])).join(', ')})`;
/** Both ends of a scale, and the middle if it means something, with enough digits to tell them apart */
const ends = ({ low, high, quantity }) => {
  const digits = Math.max(3, Math.min(8, Math.ceil(Math.log10(Math.max(Math.abs(low), Math.abs(high)) / (high - low))) + 2)) || 3;
  const text = (v) => (digits > 3 && Math.abs(v) >= 1 && Math.abs(v) < 1e7 ? String(Number(v.toPrecision(digits))).replace('-', '−') : format(v));
  return (quantity.centre !== undefined ? [low, quantity.centre, high] : [low, high]).map(text);
};

export function updateLegends(app) {
  $('legends').replaceChildren(...active(app).map(({ title, swatches, scale }) => h('div', { class: 'legend' }, h('div', { class: 'legend__title' }, title), ...(swatches
    ? [h('div', { class: 'legend__steps' }, ...swatches.map(([colour, name]) => h('div', {}, h('i', { style: `background:${unpack(colour)}` }), name)))]
    : [h('div', { class: 'legend__bar', style: `background:${gradient(scale.table)}` }), h('div', { class: 'legend__labels' }, ...ends(scale).map((text) => h('span', {}, text)))]))));
}

/** Draw the legends and a line of text with the main settings into an exported picture. */
export function drawLegends(ink, app, canvas, ratio) {
  const css = getComputedStyle(document.documentElement), font = css.getPropertyValue('--font-sans').trim(), { theme } = app.viewer;
  ink.save();
  ink.scale(ratio, ratio);
  const width = canvas.width / ratio, height = canvas.height / ratio;
  const box = (x, top, w, tall) => {
    ink.fillStyle = theme.paper(0.88);
    ink.beginPath();
    ink.roundRect(x, top, w, tall, 6);
    ink.fill();
    ink.fillStyle = theme.ink(1);
  };
  ink.textBaseline = 'top';
  active(app).forEach(({ title, swatches, scale }, row) => {
    const top = 12 + 60 * row;
    box(12, top, 200, 52);
    ink.font = `600 12px ${font}`;
    ink.textAlign = 'left';
    ink.fillText(title, 22, top + 7);
    const bars = swatches ? swatches.map(([colour]) => colour) : Array.from({ length: 180 }, (_, i) => scale.colour(scale.low + ((i + 0.5) / 180) * (scale.high - scale.low)));
    bars.forEach((colour, i) => {
      ink.fillStyle = unpack(colour);
      ink.fillRect(22 + (i * 180) / bars.length, top + 24, 180 / bars.length + 0.5, 9);
    });
    ink.fillStyle = theme.ink(1);
    ink.font = `11px ${font}`;
    const marks = swatches ? swatches.map(([, name]) => name) : ends(scale);
    marks.forEach((mark, i) => {
      ink.textAlign = swatches ? 'center' : i === 0 ? 'left' : i === marks.length - 1 ? 'right' : 'center';
      ink.fillText(mark, swatches ? 22 + (180 * (i + 0.5)) / marks.length : 22 + (180 * i) / (marks.length - 1), top + 37);
    });
  });
  const { forces, system } = app.scene, s = app.frame.status, known = knownFor(app.scene, s.N);
  const line = [`Thomson Explorer · N = ${s.N}`, system.surface === 'torus' ? `torus, R/r = ${system.ratio}` : 'sphere', forces.power ? `V = 1/r${forces.power === 1 ? '' : `^${forces.power}`}` : 'V = −ln r', `E = ${energyText(s)}`,
    ...(known === undefined ? [] : [`lowest known ${known}`]), ...(minimises(app.scene) ? [] : [METHODS[app.scene.method.name].label])].join(' · ');
  ink.font = `11px ${font}`;
  ink.textAlign = 'left';
  const w = ink.measureText(line).width;
  box(width - w - 28, height - 32, w + 16, 22);
  ink.fillText(line, width - w - 20, height - 26);
  ink.restore();
}
