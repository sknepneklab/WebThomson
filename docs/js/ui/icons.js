// Icons. The first group is copied from WebABP; the rest is drawn in the same style.

const ICONS = {
  'visualisation': `<path d="M2.5 12 C 5 7.5 8.5 5.5 12 5.5 C 15.5 5.5 19 7.5 21.5 12 C 19 16.5 15.5 18.5 12 18.5 C 8.5 18.5 5 16.5 2.5 12 Z"/><circle cx="12" cy="12" r="2.8"/><circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none"/>`,
  'analysis': `<polyline points="3 4 3 21 21 21"/><polyline points="5.5 16 9.5 11 13.5 13.5 19 6.5"/><circle cx="5.5" cy="16" r="1.2" fill="currentColor" stroke="none"/><circle cx="9.5" cy="11" r="1.2" fill="currentColor" stroke="none"/><circle cx="13.5" cy="13.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="19" cy="6.5" r="1.2" fill="currentColor" stroke="none"/>`,
  'parameters': `<line x1="3" y1="6" x2="21" y2="6"/><circle cx="9" cy="6" r="2"/><line x1="3" y1="12" x2="21" y2="12"/><circle cx="16" cy="12" r="2"/><line x1="3" y1="18" x2="21" y2="18"/><circle cx="7" cy="18" r="2"/>`,
  'export': `<polyline points="3 14 3 20 21 20 21 14"/><line x1="12" y1="3" x2="12" y2="14"/><polyline points="7.5 9.5 12 14 16.5 9.5"/>`,
  'notes': `<path d="M6 3 H 15 L 19 7 V 21 H 6 Z"/><polyline points="15 3 15 7 19 7"/><line x1="9" y1="12" x2="14" y2="12"/><line x1="9" y1="15.5" x2="13" y2="15.5"/><path d="M9.4 18.8 C 9.4 17 10.4 16.4 11.4 16.4 C 12.4 16.4 13.4 17 13.4 18.8 L 13.4 19 L 14.4 19 M 9.4 19 L 8.4 19"/>`,
  'credits': `<circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16.5"/><circle cx="12" cy="8" r="0.6" fill="currentColor" stroke="none"/>`,
  'run': `<polygon points="7 4 20 12 7 20"/>`,
  'pause': `<rect x="6.5" y="4.5" width="3.5" height="15" rx="0.5"/><rect x="14" y="4.5" width="3.5" height="15" rx="0.5"/>`,
  'reset': `<path d="M20 12 A 8 8 0 1 1 6.5 6.4"/><polyline points="4 3 6.5 6.4 10 5.5"/>`,
  'snapshot': `<path d="M3 7 H 7.5 L 9 4.5 H 15 L 16.5 7 H 21 V 19 H 3 Z"/><circle cx="12" cy="13" r="3.5"/><line x1="12" y1="10" x2="12" y2="15.5"/><polyline points="10 13.5 12 15.5 14 13.5"/>`,
  'theme-dark': `<path d="M20.5 14.5 A 8.5 8.5 0 1 1 9.5 3.5 A 7 7 0 0 0 20.5 14.5 Z"/>`,
  'theme-light': `<circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4.5"/><line x1="12" y1="19.5" x2="12" y2="22"/><line x1="2" y1="12" x2="4.5" y2="12"/><line x1="19.5" y1="12" x2="22" y2="12"/><line x1="4.93" y1="4.93" x2="6.7" y2="6.7"/><line x1="17.3" y1="17.3" x2="19.07" y2="19.07"/><line x1="4.93" y1="19.07" x2="6.7" y2="17.3"/><line x1="17.3" y1="6.7" x2="19.07" y2="4.93"/>`,
  'collapse': `<rect x="3" y="4" width="18" height="16" rx="1.5"/><line x1="9" y1="4" x2="9" y2="20"/><polyline points="16 9 13 12 16 15"/>`,
  'expand': `<rect x="3" y="4" width="18" height="16" rx="1.5"/><line x1="9" y1="4" x2="9" y2="20"/><polyline points="13 9 16 12 13 15"/>`,

  // WebVM and WebSAMoS
  'look': `<path d="M6 3.5 L18.5 12.5 L12.6 13.6 L15.8 19.8 L13 21.2 L9.9 15 L6 19 Z"/>`,
  'lasso': `<path d="M8.2 15.6 C 4.6 14.6 3 12.6 3 10.2 C 3 6.6 7 4 12 4 C 17 4 21 6.6 21 10.2 C 21 13.8 17 16.4 12 16.4 C 11.4 16.4 10.9 16.4 10.3 16.3" stroke-dasharray="3 2.6"/><circle cx="8.6" cy="16.6" r="2"/><path d="M8.2 18.6 C 8.2 20.2 7 21 5.4 21"/>`,
  'step': `<polygon points="5 4 15 12 5 20"/><line x1="19" y1="4.5" x2="19" y2="19.5"/>`,
  'recenter': `<polyline points="3 8 3 3 8 3"/><polyline points="16 3 21 3 21 8"/><polyline points="21 16 21 21 16 21"/><polyline points="8 21 3 21 3 16"/><circle cx="12" cy="12" r="2"/>`,
  'turn': `<ellipse cx="12" cy="12" rx="9" ry="3.6"/><path d="M12 3 C 16 5.5 16 18.5 12 21"/><polyline points="14.6 18.2 12 21 9.8 18.4"/>`,
  'move': `<line x1="12" y1="3" x2="12" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/><polyline points="9.5 5.5 12 3 14.5 5.5"/><polyline points="9.5 18.5 12 21 14.5 18.5"/><polyline points="5.5 9.5 3 12 5.5 14.5"/><polyline points="18.5 9.5 21 12 18.5 14.5"/>`,

  // WebThomson
  'system': `<circle cx="12" cy="12" r="9"/><path d="M12 3 L 5 9.5 L 7.5 18.5 L 16.5 18.5 L 19 9.5 Z M12 3 L12 11.5 M5 9.5 L12 11.5 L19 9.5 M7.5 18.5 L12 11.5 L16.5 18.5" stroke-width="1.2"/><circle cx="12" cy="11.5" r="1.7" fill="currentColor"/>`,
  'add': `<circle cx="12" cy="12" r="8.2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>`,
  'remove': `<circle cx="12" cy="12" r="8.2"/><line x1="8" y1="12" x2="16" y2="12"/>`,
  'carry': `<circle cx="7" cy="16.5" r="3.4"/><path d="M10.5 13.5 C 12 9 15 7 20 6.5" stroke-dasharray="2.4 2.2"/><polyline points="16.8 4 20.2 6.5 17.6 9.8"/>`,
  'scar': `<circle cx="4.5" cy="15.5" r="2.2" fill="currentColor"/><circle cx="9.6" cy="11.6" r="2.2"/><circle cx="14.6" cy="13" r="2.2" fill="currentColor"/><path d="M13 4.2 A 8 8 0 0 1 20.6 10.4"/><polyline points="21.8 7.4 20.7 10.6 17.6 9.4"/>`,
  'undo': `<path d="M8.5 5 L4 9.5 L8.5 14"/><path d="M4 9.5 H14.5 A 5 5 0 0 1 14.5 19.5 H9"/>`,
  'eye': `<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/>`,
  'left': `<path d="M4 12 A 8 8 0 1 0 6.5 6.2"/><polyline points="6 2.6 6.3 6.6 10.2 6.6"/>`,
  'right': `<path d="M20 12 A 8 8 0 1 1 17.5 6.2"/><polyline points="18 2.6 17.7 6.6 13.8 6.6"/>`,
};

export function icon(name, size = 20) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}
