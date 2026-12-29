import { parseCSV, cleanShipments, bridge, daysBetween } from './clean.js';
import { filterJobs, summarise, groupBy, exceptions, OVERDUE_DAYS } from './metrics.js';
import { h, table, inr, pct } from './ui.js';

const $ = (id) => document.getElementById(id);
const FILTERS = [['month', 'Month'], ['zone', 'Zone'], ['branch', 'Branch'],
  ['salesperson', 'Salesperson'], ['mode', 'Mode'], ['direction', 'Direction']];
const state = { filters: {}, sort: 'revenue', tab: 'overdue', asOf: '' };
let jobs = [];

const monthName = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

function setFilter(key, value) {
  state.filters[key] = value;
  // A narrower pick that no longer fits the wider one is cleared.
  if (key === 'zone') state.filters.branch = state.filters.salesperson = '';
  if (key === 'branch') state.filters.salesperson = '';
  render();
}

function renderFilters() {
  const f = state.filters;
  const controls = FILTERS.map(([key, label]) => {
    let pool = jobs;
    if ((key === 'branch' || key === 'salesperson') && f.zone) pool = pool.filter((j) => j.zone === f.zone);
    if (key === 'salesperson' && f.branch) pool = pool.filter((j) => j.branch === f.branch);
    const values = [...new Set(pool.map((j) => j[key]))].sort();
    const select = h('select', { name: key, onchange: (e) => setFilter(key, e.target.value) },
      h('option', { value: '' }, 'All'),
      values.map((v) => h('option', { value: v }, key === 'month' ? monthName(v) : v)));
    select.value = f[key] ?? '';
    return h('label', {}, label, select);
  });
  const asOf = h('input', { type: 'date', value: state.asOf, onchange: (e) => { if (e.target.value) { state.asOf = e.target.value; render(); } } });
  const reset = h('button', { type: 'button', onclick: () => { state.filters = {}; render(); } }, 'Reset filters');
  $('filters').replaceChildren(...controls, h('label', {}, 'Ageing as of', asOf), reset);
}

function card(label, value, note, cls = '') {
  return h('div', { class: `card ${cls}` }, h('span', {}, label), h('b', {}, value), h('span', {}, note));
}

function renderKpis(selected) {
  const s = summarise(selected, state.asOf);
  // With one month picked, show the change against the month before.
  const months = [...new Set(jobs.map((j) => j.month))].sort();
  const before = months[months.indexOf(state.filters.month) - 1];
  const p = before ? summarise(filterJobs(jobs, { ...state.filters, month: before }), state.asOf) : null;
  const change = (now, was) => (p && was ? `${now >= was ? '▲' : '▼'} ${Math.abs((now / was - 1) * 100).toFixed(1)}% vs ${monthName(before)}. ` : '');

  $('kpis').replaceChildren(
    card('Revenue', inr(s.revenue), `${change(s.revenue, p?.revenue)}${inr(s.revenue - s.invoiced)} not yet invoiced`),
    card('Gross profit', inr(s.gp), change(s.gp, p?.gp) || 'revenue minus cost'),
    card('GP %', pct(s.gpPct), p?.gpPct ? `${(s.gpPct - p.gpPct >= 0 ? '+' : '')}${(s.gpPct - p.gpPct).toFixed(1)} pts vs ${monthName(before)}` : 'GP ÷ revenue'),
    card('Jobs', s.jobs.toLocaleString('en-IN'), change(s.jobs, p?.jobs) || 'cancelled excluded'),
    card('Avg days invoice → payment', s.avgPayDays === null ? '–' : s.avgPayDays.toFixed(0), `${s.paid} paid jobs only; unpaid ones are not in this average`),
  );
}

function renderAttention(ex) {
  const total = (list, key) => list.reduce((t, j) => t + j[key], 0);
  const go = (tab) => () => { state.tab = tab; render(); $('exceptions-title').scrollIntoView({ behavior: 'smooth' }); };
  const item = (tab, label, value, note, cls) =>
    h('button', { class: `card ${cls}`, onclick: go(tab) }, h('span', {}, label), h('b', {}, value), h('span', {}, note));
  $('attention').replaceChildren(
    item('overdue', `⚠ Unpaid over ${OVERDUE_DAYS} days`, inr(total(ex.overdue, 'revenue')), `${ex.overdue.length} jobs`, 'alert'),
    item('uninvoiced', '⚠ Delivered, not invoiced', inr(total(ex.uninvoiced, 'revenue')), `${ex.uninvoiced.length} jobs`, 'watch'),
    item('negative', '⚠ Negative margin', inr(total(ex.negative, 'gp')), `${ex.negative.length} jobs`, 'watch'),
  );
}

function renderGroups(id, key) {
  const pool = filterJobs(jobs, state.filters, ['zone', 'branch', 'salesperson']);
  const all = summarise(pool, state.asOf);
  const groups = groupBy(pool, key, state.asOf).sort((a, b) => b.revenue - a.revenue);
  const max = Math.max(...groups.map((g) => g.revenue), 1);
  const rows = groups.map((g) => ({
    class: `click ${state.filters[key] === g.name ? 'selected' : ''}`,
    onclick: () => setFilter(key, state.filters[key] === g.name ? '' : g.name),
    cells: [
      g.name,
      [h('span', { class: 'bar', style: `width:${(g.revenue / max) * 140}px`, title: `${g.name}: ${inr(g.revenue)}` }), inr(g.revenue)],
      inr(g.gp),
      pct(g.gpPct),
      h('span', { class: g.gpPct < all.gpPct ? 'bad' : '' }, `${g.gpPct >= all.gpPct ? '▲ +' : '▼ '}${(g.gpPct - all.gpPct).toFixed(1)}`),
      g.jobs,
      inr(g.overdueValue),
    ],
  }));
  $(id).replaceChildren(table([key === 'zone' ? 'Zone' : 'Branch', 'Revenue', 'GP', 'GP %', 'GP % vs avg (pts)', 'Jobs', `Unpaid >${OVERDUE_DAYS}d`], rows, { textCols: [0, 1] }));
}

function renderPeople() {
  const pool = filterJobs(jobs, state.filters, ['salesperson']);
  const groups = groupBy(pool, 'salesperson', state.asOf).sort((a, b) => b[state.sort] - a[state.sort]);
  const sorter = (key, label) => h('button', { onclick: () => { state.sort = key; render(); } }, `${label}${state.sort === key ? ' ▼' : ''}`);
  const rows = groups.map((g, i) => ({
    class: `click ${state.filters.salesperson === g.name ? 'selected' : ''}`,
    onclick: () => setFilter('salesperson', state.filters.salesperson === g.name ? '' : g.name),
    cells: [i + 1, g.name, g.list[0].branch, inr(g.revenue), inr(g.gp), pct(g.gpPct), g.jobs, inr(g.overdueValue)],
  }));
  $('people').replaceChildren(table(['#', 'Salesperson', 'Branch', sorter('revenue', 'Revenue'), sorter('gp', 'GP'), 'GP %', 'Jobs', `Unpaid >${OVERDUE_DAYS}d`], rows, { textCols: [0, 1, 2] }));
}

function renderExceptions(ex) {
  const names = { overdue: `Unpaid over ${OVERDUE_DAYS} days`, uninvoiced: 'Delivered, not invoiced', negative: 'Negative margin' };
  $('tabs').replaceChildren(...Object.keys(names).map((k) =>
    h('button', { class: state.tab === k ? 'active' : '', onclick: () => { state.tab = k; render(); } }, `${names[k]} (${ex[k].length})`)));
  const rows = ex[state.tab].map((j) => ({
    cells: [j.jobNo, j.customer, j.branch, j.salesperson, j.status, inr(j.revenue),
      h('span', { class: j.gp < 0 ? 'bad' : '' }, inr(j.gp)),
      j.invoiceDate ?? '–',
      j.invoiceDate && !j.paymentDate ? daysBetween(j.invoiceDate, state.asOf) : '–'],
  }));
  $('exceptions').replaceChildren(rows.length
    ? table(['Job', 'Customer', 'Branch', 'Salesperson', 'Status', 'Revenue', 'GP', 'Invoiced', 'Days unpaid'], rows, { textCols: [0, 1, 2, 3, 4] })
    : h('p', { class: 'muted' }, 'Nothing here for this selection.'));
}

function render() {
  renderFilters();
  const selected = filterJobs(jobs, state.filters);
  const ex = exceptions(selected, state.asOf);
  $('scope').textContent = `${selected.length} jobs, booked 1 Sep – 30 Nov 2026. Month means booking month. Totals include booked jobs that are not yet invoiced.`;
  renderKpis(selected);
  renderAttention(ex);
  renderGroups('zones', 'zone');
  renderGroups('branches', 'branch');
  renderPeople();
  renderExceptions(ex);
}

function renderQuality(raw, issues) {
  const steps = bridge(raw, jobs);
  const first = steps[0], last = steps.at(-1);
  const rows = steps.map((s, i) => ({
    cells: [s.step, inr(s.revenue), i ? inr(s.revenue - steps[i - 1].revenue) : '–', inr(s.gp), i ? inr(s.gp - steps[i - 1].gp) : '–', s.rows],
  }));
  $('quality').replaceChildren(
    h('h2', {}, 'Effect on the headline numbers'),
    h('p', {}, `Revenue: ${inr(first.revenue)} → ${inr(last.revenue)}. Gross profit: ${inr(first.gp)} → ${inr(last.gp)}. The raw figures add rupees, dollars and dirhams together, so they are not a real total.`),
    h('div', { class: 'scroll' }, table(['Step', 'Revenue', 'Change', 'GP', 'Change', 'Rows'], rows)),
    h('h2', {}, 'Issues found'),
    ...issues.map((i) => h('details', {},
      h('summary', {}, `${i.title} — ${i.rows.length} rows — ${i.action}`),
      h('p', {}, i.how),
      h('div', { class: 'scroll' }, table(['CSV line', 'Job', 'Branch', 'What'],
        i.rows.slice(0, 5).map((r) => ({ cells: [r.line, r.job_no, r.branch, r.detail] })), { textCols: [0, 1, 2, 3] })),
      i.rows.length > 5 ? h('p', { class: 'muted' }, `First 5 of ${i.rows.length}.`) : null)),
    h('h2', {}, 'Send back to the branches'),
    h('div', { class: 'scroll' }, table(['Issue', 'Rows', 'Fix at source', 'Branches (rows)'],
      issues.filter((i) => i.rows.length).map((i) => {
        const by = {};
        for (const r of i.rows) by[r.branch] = (by[r.branch] ?? 0) + 1;
        const top = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([b, n]) => `${b} (${n})`).join(', ');
        return { cells: [i.title, i.rows.length, h('span', {}, i.branchAction), h('span', {}, top)] };
      }), { textCols: [0, 2, 3] })),
  );
  for (const td of $('quality').querySelectorAll('table:last-of-type td')) td.classList.add('wrap');
}

function route() {
  const page = ['quality', 'enquiries'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
  for (const s of document.querySelectorAll('.page')) s.hidden = s.id !== page;
  for (const a of document.querySelectorAll('nav a')) a.classList.toggle('active', a.hash === `#${page}`);
}
window.addEventListener('hashchange', route);
route();

try {
  const res = await fetch('data/shipments.csv');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = parseCSV(await res.text());
  const cleaned = cleanShipments(raw);
  jobs = cleaned.jobs;
  // Age invoices from the latest date in the extract, not from today.
  state.asOf = jobs.flatMap((j) => [j.invoiceDate, j.paymentDate]).filter(Boolean).sort().at(-1);
  render();
  renderQuality(raw, cleaned.issues);
  document.getElementById('salesperson-list').replaceChildren(
    ...[...new Set(jobs.map((j) => j.salesperson))].sort().map((n) => h('option', { value: n })));
} catch (err) {
  $('scope').textContent = `Could not load the data: ${err.message}. Serve this folder over HTTP (npm start).`;
}
