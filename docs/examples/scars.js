export default {
  id: 'scars',
  label: 'Scars',
  scene: { system: { particles: 1000, start: 'random' }, view: { graph: 'defects' } },
  guide: {
    intro: 'In a large crystal on a sphere, twelve single fives would strain the lattice too much. Lines of fives and sevens grow out of them. They are called scars.',
    sections: [
      {
        title: 'What to do',
        body: [
          'Press <b>Run</b> and wait for the crystal. Then <b>double click</b> a red or yellow particle: the page finds the scar it belongs to and the ring of the perfect lattice around it.',
          'If the ring has equal sides, the inside can be turned until it fits again: by 72° for a scar with the charge +1. This is the way the original applet explored other minima. Turn it, and relax again. Is the energy lower?',
        ],
        tries: [
          { label: '1000 particles', set: { 'system.start': 'random', 'system.particles': 1000, 'method.name': 'fire' } },
          { label: 'Pick a scar', start: false, run: (app) => {
            const { viewer } = app, near = viewer.camera.axes.slice(6), ids = Array.from({ length: viewer.N }, (_, i) => i).filter((i) => viewer.degree(i) !== 6);
            const front = (i) => near.reduce((sum, a, k) => sum + a * viewer.positions[3 * i + k], 0);
            return app.selectScar(ids.reduce((a, b) => (front(b) > front(a) ? b : a), ids[0] ?? -1));
          } },
          { label: 'Show the strain', set: { 'view.skin': 'strain' }, start: false },
          { label: 'Plain surface', set: { 'view.skin': 'plain' }, start: false },
        ],
      },
      {
        title: 'What to look for',
        list: ['Nearly every scar has one five more than it has sevens.', 'The best crystals have scars from about 400 particles on, and the scars get longer as the crystal gets larger. After a random start there are some even with 200.', 'Such scars were seen in experiments, with small beads on drops of water in oil.'],
      },
    ],
    references: ['bowick2000', 'bowick2002', 'bausch2003', 'wales2009'],
  },
};
