const start = (N) => ({ 'system.surface': 'sphere', 'system.start': 'random', 'system.particles': N, 'method.name': 'discs' });
export default {
  id: 'discs',
  label: 'Discs that grow until they jam',
  scene: { system: { particles: 24 }, method: { name: 'discs', speed: 20 }, view: { graph: 'closest', size: 1.4, skin: 'neighbours', cells: 'cells' } },
  guide: {
    intro: 'What is the largest size of equal discs that fit onto a sphere? This question is named after the botanist Tammes, who asked it about the holes of pollen grains.',
    sections: [
      {
        title: 'What happens',
        body: ['The discs move at random, and whenever there is room they grow. In the end none of them can move. The original applet has this method, which follows W. Krauth.'],
        tries: [{ label: '12 discs', set: start(12) }, { label: '24 discs: a snub cube', set: start(24) }, { label: '50 discs', set: start(50) }, { label: 'Grow slowly', set: { 'method.growth': 0.01 } }, { label: 'And as charges?', set: { 'method.name': 'fire' } }],
      },
      {
        title: 'What to look for',
        list: ['For 12 discs the smallest distance is 1.0515, for 24 it is 0.7442. Both are proved to be the best.', 'The best packing and the lowest Coulomb energy are different questions, and for most numbers they have different answers.', 'The faster the discs grow, the earlier they jam.'],
      },
    ],
    references: ['krauth2002', 'lubachevsky1990', 'saff1997'],
  },
};
