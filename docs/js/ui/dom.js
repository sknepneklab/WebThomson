// Small helpers for building the page.

/** h('button', { class: 'button', onclick }, 'Run') makes an element. Strings become text, never markup. */
export function h(tag, properties = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'html') element.innerHTML = value;                // only for text that ships with the page
    else if (name in element && name !== 'list' && typeof value !== 'string') element[name] = value;
    else element.setAttribute(name === 'className' ? 'class' : name, value === true ? '' : value);
  }
  element.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return element;
}

export const $ = (id) => document.getElementById(id);

/** A number with a sensible number of digits. */
export function format(value, digits = 3) {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const size = Math.abs(value);
  if (size >= 1e5 || size < 1e-3) return value.toExponential(1).replace('e+', 'e').replace('-', '−').replace('e-', 'e−');
  return value.toFixed(Math.max(0, Math.min(4, digits - 1 - Math.floor(Math.log10(size))))).replace('-', '−');
}

export function download(name, content, type = 'text/plain') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const link = h('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** An energy with all digits that mean something. Energies from the tree are good to three or four digits only. */
export function energyText({ energy, approximate }) {
  if (!Number.isFinite(energy)) return '—';
  const size = Math.abs(energy), digits = size < 1 ? 0 : Math.floor(Math.log10(size)) + 1;
  const text = size >= 1e14 ? energy.toExponential(approximate ? 3 : 10) : approximate ? String(Number(energy.toPrecision(4))) : energy.toFixed(Math.max(0, Math.min(9, 13 - digits)));
  return (approximate ? '≈ ' : '') + text.replace('-', '−');
}
