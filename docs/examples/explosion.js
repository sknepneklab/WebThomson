const spiral = (N, twist = 1) => ({ 'system.surface': 'sphere', 'system.start': 'spiral', 'system.particles': N, 'system.twist': twist, 'method.name': 'relax', 'method.speed': 2 });
export default {
  id: 'explosion',
  label: 'A spiral that explodes',
  scene: { system: { start: 'spiral', particles: 300, twist: 0.4 }, method: { name: 'relax', speed: 2 }, view: { graph: 'force' } },
  guide: {
    intro: 'Points on a spiral cover a sphere quite evenly if the twist is right. If it is not, they sit close together in rows, and relaxation makes them explode.',
    sections: [
      {
        title: 'Things to try',
        tries: [{ label: 'A loose spiral', set: spiral(300, 0.4) }, { label: 'A very loose one', set: spiral(200, 0.1) }, { label: 'An even spiral', set: spiral(300, 1) }, { label: 'A dense one', set: spiral(500, 2.2) }],
      },
      {
        title: 'What to look for',
        list: [
          'Here the original method of the applet is used: every particle moves along its force, and the page adapts the length of the step. Follow the forces in the graph. They do not fall evenly: whenever the crystal finds a new shape, they rise for a while.',
          'The even spiral is already a good guess. For 300 particles its energy is only 0.03% above the best one that is known.',
          'Change to <b>FIRE</b> on the Method tab and start again: it arrives with about ten times fewer steps.',
        ],
      },
    ],
    references: ['saff1997', 'bitzek2006'],
  },
};
