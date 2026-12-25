const place = (N) => ({ 'system.surface': 'sphere', 'system.start': 'random', 'system.particles': N, 'method.name': 'fire' });
export default {
  id: 'small',
  label: 'Small numbers',
  scene: { system: { particles: 12 }, method: { speed: 1 }, view: { dual: false, size: 1.2, sixes: 'full', graph: 'excess' } },
  guide: {
    intro: 'With a few particles the answers are well-known solids, but not always the ones you would guess.',
    sections: [
      {
        title: 'Things to try',
        tries: [
          { label: '4: a tetrahedron', set: place(4) }, { label: '6: an octahedron', set: place(6) }, { label: '8: not a cube!', set: place(8) },
          { label: '12: an icosahedron', set: place(12) }, { label: '20: not a dodecahedron', set: place(20) }, { label: '32: a football', set: { ...place(32), 'view.dual': true } }, { label: '72: no mirror', set: place(72) },
        ],
        body: ['Every try starts at random. Up to 15 particles all starts lead to the same place. With 16 there are two minima for the first time.'],
      },
      {
        title: 'What to look for',
        list: [
          'Eight particles do not sit on the corners of a cube. One side turns by 45°, and all get further away from each other.',
          'The cells of 32 particles are those of a football: 12 pentagons and 20 hexagons. The atoms of a C<sub>60</sub> molecule sit on the 60 corners.',
          'For 72 particles, the twelve fives are the corners of an icosahedron, but the lattice between them is twisted. It is the configuration (2, 1), as in the shell of some viruses.',
        ],
      },
    ],
    references: ['erber1991', 'thomson1904'],
  },
};
