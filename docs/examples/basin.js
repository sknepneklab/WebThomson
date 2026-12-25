const start = (N) => ({ 'system.surface': 'sphere', 'system.start': 'random', 'system.particles': N, 'method.name': 'basin', 'view.graph': 'search' });
export default {
  id: 'basin',
  label: 'Basin hopping',
  scene: { system: { particles: 100 }, method: { name: 'basin', speed: 1000 }, view: { graph: 'search' } },
  guide: {
    intro: 'A minimiser goes to the next minimum. To find a better one, basin hopping changes the crystal, minimises again, and decides whether to stay.',
    sections: [
      {
        title: 'What to do',
        body: ['Press <b>Run</b>. The graph shows the energy of every attempt, and the lowest one so far. The status bar says how far it is from the lowest energy that is known.'],
        tries: [
          { label: '61 particles', set: start(61) }, { label: '100 particles', set: start(100) }, { label: '200 particles', set: start(200) }, { label: '400 particles: hard', set: start(400) },
          { label: 'Watch it try', set: { 'method.watch': true, 'method.speed': 5 } }, { label: 'Back to full speed', set: { 'method.watch': false, 'method.speed': 1000 } },
        ],
      },
      {
        title: 'Three ways to change a crystal',
        list: ['<b>Shake</b>: every particle moves a little.', '<b>Jump</b>: a particle with a high energy goes to where there is room.', '<b>Turn</b>: a cap of the sphere is turned against the rest.'],
        body: ['The temperature decides how often a worse minimum is accepted. With 0 it only goes down and gets stuck early. If it is too high, it forgets what it has found.'],
      },
      {
        title: 'Can you beat the table?',
        body: ['The energies in the table were found with this method, and with a lot of computer time. For 100 particles this page finds the same one within seconds. With several hundred it is a matter of luck and patience.'],
      },
    ],
    references: ['wales1997', 'wales2006', 'wales2009'],
  },
};
