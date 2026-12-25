export default {
  id: 'powers',
  label: 'Other forces',
  scene: { system: { particles: 400 }, forces: { power: 12 }, view: { skin: 'distance', cells: 'cells', graph: 'force' } },
  guide: {
    intro: 'The energy of a pair can be any power of the distance. How much does the crystal care?',
    sections: [
      {
        title: 'Things to try',
        tries: [
          { label: 'Logarithm: n = 0', set: { 'forces.power': 0, 'method.name': 'fire' } }, { label: 'Charges: n = 1', set: { 'forces.power': 1, 'method.name': 'fire' } },
          { label: 'Dipoles: n = 3', set: { 'forces.power': 3, 'method.name': 'fire' } }, { label: 'Nearly hard: n = 12', set: { 'forces.power': 12, 'method.name': 'fire' } },
          { label: 'On a torus', set: { 'system.surface': 'torus', 'system.ratio': 1.8 } }, { label: 'Back to the sphere', set: { 'system.surface': 'sphere' } },
        ],
        body: ['The surface is coloured by the distance to the closest particle, in units of the distance in a perfect lattice.'],
      },
      {
        title: 'What to look for',
        list: ['On the sphere all exponents lead to similar crystals. The theory of these crystals says so: they are elastic sheets, and only the stiffness differs.', 'On a torus it is different. Charges crowd on the outside: with <i>R</i>/<i>r</i> = 1.8 the outer half has 68% of the area, but 85% of the charges. For <i>n</i> = 3 and more they spread almost evenly.'],
      },
    ],
    references: ['bowick2002', 'giomi2008'],
  },
};
