const relax = { 'method.name': 'fire' };
export default {
  id: 'faces',
  label: 'From 12 to 32 to 92',
  scene: { system: { particles: 12 }, method: { speed: 1 }, view: { graph: 'excess', sixes: 'full' } },
  guide: {
    intro: 'A trick from the original applet: put a new particle in the middle of every triangle, and relax.',
    sections: [
      {
        title: 'Step by step',
        tries: [
          { label: '1. Twelve particles', set: { 'system.start': 'random', 'system.particles': 12, ...relax } },
          { label: '2. Add to all faces', run: (app) => app.edit('centres') },
          { label: 'Start over', set: { 'system.start': 'random', 'system.particles': 12, ...relax }, start: false },
        ],
        body: ['Wait until it has stopped, then press the second button again. Every time the number of particles grows from <i>N</i> to 3<i>N</i> − 4: 12, 32, 92, 272, 812, 2432.'],
      },
      {
        title: 'What to look for',
        list: [
          'For 12 and 32 particles this is the best possible arrangement, as far as anybody knows. The status bar compares it with the table.',
          'For 92 there is something better, although this one is perfectly icosahedral. Try to find it with <b>basin hopping</b> on the Method tab.',
          'With more and more particles, twelve single fives cost more and more energy. See the example on scars.',
        ],
      },
      {
        title: 'The same with edges',
        tries: [{ label: 'Add to all edges', run: (app) => app.edit('midpoints') }],
        body: ['A particle in the middle of every edge leads from <i>N</i> to 4<i>N</i> − 6: 12, 42, 162, 642.'],
      },
    ],
    references: ['altschuler1997', 'wales2006'],
  },
};
