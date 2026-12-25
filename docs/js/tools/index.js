// The tools, in the order of the toolbar. To add one, write an object like those below and list it here.
//
// A tool is an object with
//   id, icon, label, key         how it appears in the toolbar, and its key on the keyboard
//   help                         what to do with it, shown while it is in use
//   moves                        optional; what dragging does: 'turn' or 'move'. Without it, dragging turns the picture
//   click(p), twice(p)           the pointer went down and up in one place, or did so twice (optional)
//   start(p), drag(p), end(p)    optional; start returns true if the tool takes the drag, otherwise the picture moves
//   cancel()                     optional; returns true if there was something to give up
//   paint(ink, viewer)           optional; draws on the picture
// p has the place on screen (sx, sy), the number of the particle under the pointer or -1, and the keys shift, ctrl, alt, meta.

const addAt = (app, p) => {
  const at = app.viewer.surfaceAt(p.sx, p.sy);
  if (at) app.edit('add', { at });
};
const removeAt = (app, p) => { if (p.particle >= 0) app.edit('remove', { ids: [p.particle] }); };

/** Drag one particle along the surface. */
function carrying(app) {
  let id = -1, first = false;
  return {
    start(p) {
      id = p.particle;
      first = true;
      return id >= 0;
    },
    drag(p) {
      const to = app.viewer.surfaceAt(p.sx, p.sy);
      if (!to || id < 0) return;
      app.drag('move', { id, to }, first);
      first = false;
    },
    end() { id = -1; },
    cancel() {
      const busy = id >= 0;
      id = -1;
      return busy;
    },
  };
}

/** Click to select, drag to turn. With keys, the mouse does what it did in the Thomson Applet: Shift and a click add a particle,
 *  Ctrl and a click remove one, and with both keys a particle can be dragged. Two clicks pick a scar. */
function look(app) {
  const carry = carrying(app);
  return {
    id: 'look', icon: 'look', label: 'Select and look around', key: 'v',
    click(p) {
      if (p.shift && p.ctrl) return;
      if (p.shift) addAt(app, p);
      else if (p.ctrl) removeAt(app, p);
      else if (p.meta || p.alt) {
        const chosen = new Set(app.selection);
        if (p.particle >= 0 && !chosen.delete(p.particle)) chosen.add(p.particle);
        app.select(chosen);
      } else app.select(p.particle >= 0 ? [p.particle] : []);
    },
    twice(p) { app.selectScar(p.particle); },
    start: (p) => p.shift && p.ctrl && carry.start(p),
    drag: carry.drag, end: carry.end, cancel: carry.cancel,
  };
}

const drags = (id, icon, label, key, moves, help) => (app) => ({ id, icon, label, key, moves, help, click: (p) => look(app).click(p) });

/** Select everything inside a loop drawn by hand. */
function lasso(app) {
  let curve = null, extend = false;
  return {
    id: 'lasso', icon: 'lasso', label: 'Select a region', key: 'l',
    help: 'Draw a loop around particles to select them. Hold Shift to add to the selection.',
    start(p) {
      curve = [[p.sx, p.sy]];
      extend = p.shift;
      return true;
    },
    drag(p) { curve.push([p.sx, p.sy]); },
    end() {
      const found = app.viewer.inside(curve);
      curve = null;
      app.select(extend ? [...app.selection, ...found] : found);
    },
    click(p) {
      curve = null;
      app.select(p.particle >= 0 ? [p.particle] : []);
    },
    cancel() {
      const drawing = curve !== null;
      curve = null;
      return drawing;
    },
    paint(ink, viewer) {
      if (!curve || curve.length < 2) return;
      ink.beginPath();
      curve.forEach(([x, y], i) => ink[i ? 'lineTo' : 'moveTo'](x, y));
      ink.closePath();
      ink.fillStyle = viewer.theme.ember(0.14);
      ink.fill();
      ink.strokeStyle = viewer.theme.ink(0.9);
      ink.lineWidth = 1.5;
      ink.setLineDash([5, 4]);
      ink.stroke();
    },
  };
}

const ringAt = (ink, viewer, x, y, r, dashed = false) => {
  ink.strokeStyle = viewer.theme.ember(1);
  ink.lineWidth = 2;
  if (dashed) ink.setLineDash([3, 3]);
  ink.beginPath();
  ink.arc(x, y, r, 0, 2 * Math.PI);
  ink.stroke();
};

const add = (app) => ({
  id: 'add', icon: 'add', label: 'Add a particle', key: 'a', help: 'Click on the surface to put a particle there. Drag to turn the picture.',
  click: (p) => addAt(app, p),
  paint(ink, viewer) {
    const p = viewer.pointer, at = p && viewer.surfaceAt(p.sx, p.sy);
    if (at) ringAt(ink, viewer, p.sx, p.sy, 7, true);
  },
});

const remove = (app) => ({
  id: 'remove', icon: 'remove', label: 'Remove a particle', key: 'x', help: 'Click a particle to take it out. Drag to turn the picture.',
  click: (p) => removeAt(app, p),
  paint(ink, viewer) {
    const at = viewer.pointer?.particle >= 0 && viewer.pointer.particle < viewer.N && viewer.place(viewer.pointer.particle);
    if (at) ringAt(ink, viewer, at.x, at.y, Math.max(6, at.r + 3));
  },
});

const carry = (app) => ({
  id: 'carry', icon: 'carry', label: 'Move a particle', key: 'm', help: 'Drag a particle along the surface. While a method runs, the others make room.',
  ...carrying(app),
  click: (p) => app.select(p.particle >= 0 ? [p.particle] : []),
});

/** Pick a scar, and turn its inside by hand. */
function scar(app) {
  let from = null;
  /** Direction from the middle of the scar to the pointer, as an angle on the surface: so it is right from wherever one looks. */
  const angle = (p) => {
    const { viewer, cap } = app, sum = [0, 0, 0], at = viewer.surfaceAt(p.sx, p.sy);
    if (!at) return null;
    for (const i of cap.border) for (let k = 0; k < 3; k++) sum[k] += viewer.positions[3 * i + k];
    const middle = viewer.surface.project(sum.map((s) => s / cap.border.length)), n = viewer.surface.normal(middle), d = at.map((x, k) => x - middle[k]);
    const least = n.map(Math.abs).indexOf(Math.min(...n.map(Math.abs))), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const side = [0, 1, 2].map((k) => (k === least ? 1 : 0) - n[least] * n[k]);              // across n, and up is across both
    const up = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]];
    return Math.atan2(dot(d, up), dot(d, side));
  };
  return {
    id: 'scar', icon: 'scar', label: 'Pick and turn a scar', key: 's',
    help: 'Click a coloured particle to pick its scar, the chain of defects it belongs to. Then drag its inside to turn it.',
    click: (p) => app.selectScar(p.particle),
    start(p) {
      if (!app.cap?.inside.includes(p.particle)) return false;
      from = { angle: angle(p), done: 0, first: true };
      return from.angle !== null;
    },
    drag(p) {
      if (!from || !app.cap) return;
      const now = angle(p);
      if (now === null) return;
      let step = now - from.angle;
      step -= 2 * Math.PI * Math.round(step / (2 * Math.PI));
      from.done += step;                                   // turns are added up while the worker is busy
      from.angle = now;
      if (app.dragging) return;
      app.drag('turn', { ids: app.cap.inside, around: app.cap.border, angle: from.done }, from.first);
      Object.assign(from, { done: 0, first: false });
    },
    end() {
      if (from?.done && app.cap) app.edit('turn', { ids: app.cap.inside, around: app.cap.border, angle: from.done, part: !from.first });
      from = null;
    },
    cancel() {
      const busy = from !== null;
      from = null;
      return busy;
    },
  };
}

const all = [
  look, lasso, null, add, remove, carry, scar, null,
  drags('turn', 'turn', 'Turn the picture', 'r', 'turn', 'Drag to turn the picture. Shift moves it instead, and the right button zooms.'),
  drags('move', 'move', 'Move the picture', 'p', 'move', 'Drag to move the picture. The right button zooms.'),
];
export const makeTools = (app) => all.map((make) => make && make(app));
