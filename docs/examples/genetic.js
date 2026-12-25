const start = (N) => ({ 'system.surface': 'sphere', 'system.start': 'random', 'system.particles': N, 'method.name': 'genetic', 'view.graph': 'search' });
export default {
  id: 'genetic',
  label: 'Survival of the fittest',
  scene: { system: { particles: 60 }, method: { name: 'genetic', speed: 200 }, view: { graph: 'search' } },
  guide: {
    intro: 'A genetic algorithm keeps a colony of crystals. Two of them are cut through the middle, and a child gets one half of each.',
    sections: [
      {
        title: 'How it goes',
        body: ['The first colony is random. All children relax to the next minimum. Then the crystals with the lowest energy live on, and one more that is just lucky. Twins do not count twice.', 'When the last generation is complete, the best crystal is relaxed as far as possible.'],
        tries: [
          { label: '60 particles', set: start(60) }, { label: '100 particles', set: start(100) }, { label: '150 particles', set: start(150) },
          { label: 'A larger colony', set: { ...start(100), 'method.colony': 12, 'method.generations': 30 } }, { label: 'Watch the children grow up', set: { 'method.watch': true, 'method.speed': 5 } }, { label: 'Back to full speed', set: { 'method.watch': false, 'method.speed': 1000 } },
        ],
      },
      { title: 'What to look for', list: ['The mean energy of the colony falls towards the lowest one. When the two meet, there is nothing new to learn.', 'Compare it with basin hopping. Which one gets lower in the same time?'] },
    ],
    references: ['deaven1995'],
  },
};
