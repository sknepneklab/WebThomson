const torus = (N, ratio) => ({ 'system.surface': 'torus', 'system.start': 'random', 'system.particles': N, 'system.ratio': ratio, 'method.name': 'fire' });
export default {
  id: 'torus',
  label: 'On a torus',
  scene: { system: { surface: 'torus', particles: 500, ratio: 1.8 }, forces: { power: 3 }, view: { graph: 'excess' } },
  guide: {
    intro: 'A torus could do without any defects: all charges add up to 0. But it is curved like a sphere on the outside and like a saddle on the inside.',
    sections: [
      {
        title: 'Things to try',
        tries: [{ label: 'A fat torus', set: torus(500, 1.3) }, { label: 'In between', set: torus(500, 1.8) }, { label: 'A thin one', set: torus(500, 4) }, { label: 'Few particles', set: torus(60, 1.8) }, { label: 'As charges', set: { 'forces.power': 1 } }],
      },
      {
        title: 'What to look for',
        list: ['Fives (red) sit on the outside, and sevens (yellow) near the hole. There a five or a seven suits the curvature.', 'Theory says that the best crystal on a thin torus has no defects, and on a fat one it has many. After a random start there are always more, because some are left over and cannot get away. Try <b>basin hopping</b> with 60 particles.', 'Count the red and the yellow ones: with a four counted twice, there are as many on both sides.'],
      },
    ],
    references: ['giomi2008', 'bowick2000'],
  },
};
