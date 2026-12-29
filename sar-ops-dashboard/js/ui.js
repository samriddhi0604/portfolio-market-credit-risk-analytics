// Tiny DOM helper. Text always goes in as text nodes, so typed input cannot inject HTML.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== false && v !== null) el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined));
  return el;
}

export function table(headers, rows, { textCols = [0] } = {}) {
  const cls = (i) => (textCols.includes(i) ? 'text' : undefined);
  return h('table', {},
    h('thead', {}, h('tr', {}, headers.map((c, i) => h('th', { class: cls(i) }, c)))),
    h('tbody', {}, rows.map(({ cells, ...attrs }) =>
      h('tr', attrs, cells.map((c, i) => h('td', { class: cls(i) }, c))))));
}

export function inr(n) {
  const abs = Math.abs(n), sign = n < 0 ? '−' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}
export const pct = (n) => (n === null ? '–' : `${n.toFixed(1)}%`);
