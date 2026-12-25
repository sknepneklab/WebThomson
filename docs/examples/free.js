export default {
  id: 'free',
  label: 'Free exploration',
  scene: { view: { graph: 'excess' } },
  guide: {
    intro: 'Particles that push each other away have been thrown onto a sphere. Where will they go?',
    sections: [
      {
        title: 'Start here',
        body: [
          'Press <b>Run</b>. The particles find a crystal, and the run stops when it is at a minimum of the energy.',
          'Then change the crystal: hold <b>Shift</b> and click to add a particle, or <b>Ctrl</b> and click to take one out. Press Run again, or do it while it runs.',
        ],
        tries: [
          { label: 'Another random start', run: (app) => app.again() },
          { label: 'Add a particle and relax', run: (app) => app.edit('addRandom') },
          { label: 'Take one out and relax', run: (app) => app.edit('removeRandom') },
          { label: 'Look for a lower energy', set: { 'method.name': 'basin', 'view.graph': 'search' } },
        ],
      },
      {
        title: 'What to look for',
        list: [
          'Most particles have six neighbours. The coloured ones do not: red has five, yellow has seven.',
          'Take away the yellow ones from the red ones: twelve are left, always.',
          'Each start ends somewhere else. There are very many minima, and only a table of the best ones that anybody has found.',
        ],
      },
    ],
    references: ['erber1991', 'altschuler1997'],
  },
};
