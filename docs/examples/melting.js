const heat = (T) => ({ 'method.name': 'montecarlo', 'method.temperature': T });
export default {
  id: 'melting',
  label: 'Melting',
  scene: { system: { start: 'icosahedral', m: 6, n: 0 }, method: { name: 'montecarlo', temperature: 0.005, speed: 5 }, view: { graph: 'defects', skin: 'neighbours', cells: 'cells' } },
  guide: {
    intro: 'At a temperature the particles never come to rest. If it gets too hot, the crystal melts.',
    sections: [
      {
        title: 'Things to try',
        body: ['Press <b>Run</b> and heat the crystal step by step. The cells show who has how many neighbours.'],
        tries: [{ label: 'Cold: T = 0.005', set: heat(0.005) }, { label: 'Warm: T = 0.012', set: heat(0.012) }, { label: 'Hot: T = 0.02', set: heat(0.02) }, { label: 'Liquid: T = 0.1', set: heat(0.1) }, { label: 'Freeze it again', set: { 'method.name': 'fire' } }],
      },
      {
        title: 'What to look for',
        list: [
          'In the cold crystal all particles stay with their neighbours. Pairs of a five and a seven appear for a moment and vanish.',
          'A flat crystal of electrons melts when its temperature reaches about 0.014 in the units of this page. This was measured for electrons on liquid helium. A small sphere melts more gradually.',
          'The sum of all charges is still 12, even in the liquid.',
        ],
      },
    ],
    references: ['metropolis1953', 'grimes1979'],
  },
};
