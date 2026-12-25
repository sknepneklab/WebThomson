const ico = (m, n) => ({ 'system.surface': 'sphere', 'system.start': 'icosahedral', 'system.m': m, 'system.n': n });
export default {
  id: 'icosahedral',
  label: 'Icosahedral crystals (m, n)',
  scene: { system: { start: 'icosahedral', m: 6, n: 4 }, view: { skin: 'energy', cells: 'triangles', graph: 'excess' } },
  guide: {
    intro: 'The most regular crystals on a sphere have just twelve fives, at the corners of an icosahedron. Caspar and Klug found that the shells of many viruses are built this way.',
    sections: [
      {
        title: 'What it means',
        body: ['From one five to the next it is <i>m</i> steps along a row of the lattice, and then <i>n</i> steps after a turn by 60°. If <i>m</i> and <i>n</i> differ and none is 0, the crystal is not the same as its mirror image.'],
        tries: [
          { label: '(6, 0): 362 particles', set: ico(6, 0), start: false }, { label: '(4, 4): 482 particles', set: ico(4, 4), start: false },
          { label: '(6, 4): 762 particles', set: ico(6, 4), start: false }, { label: '(10, 0): 1002 particles', set: ico(10, 0), start: false }, { label: 'Relax it', set: { 'method.name': 'fire' } },
        ],
      },
      {
        title: 'Is this the best?',
        body: ['The surface is coloured by the energy of the particles. It is high around the fives. Try what the original applet suggests: take particles out there, or add some on the faces, and relax.'],
        tries: [
          { label: 'Take out all fives', run: (app) => app.edit('remove', { ids: Array.from({ length: app.viewer.N }, (_, i) => i).filter((i) => app.viewer.degree(i) === 5) }) },
          { label: 'Shake it: basin hopping', set: { 'method.name': 'basin', 'view.graph': 'search' } },
        ],
        list: ['Many of the twisted ones are the best crystals that are known for their number of particles, up to (5, 2) with 392.', 'The straight ones (<i>m</i>, 0) are not, except for the icosahedron itself. And with more particles, crystals with scars are better.'],
      },
    ],
    references: ['caspar1962', 'altschuler1997', 'bowick2002'],
  },
};
