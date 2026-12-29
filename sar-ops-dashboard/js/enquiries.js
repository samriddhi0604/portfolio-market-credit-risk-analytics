import { STAGES, localToday, followUps } from './followups.js';
import { h, table } from './ui.js';

const KEY = 'sar.enquiries.v1';
const $ = (id) => document.getElementById(id);

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function save(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    alert('Could not save. Browser storage is full or blocked.');
    return false;
  }
}

// Read, change and write in one go so another open tab is not overwritten.
function update(id, changes) {
  save(load().map((e) => (e.id === id ? { ...e, ...changes } : e)));
  render();
}

function render() {
  const list = load();
  const { overdue, dueToday } = followUps(list, localToday());
  const box = (title, items, cls) => h('div', { class: `card ${cls}` },
    h('span', {}, title), h('b', {}, String(items.length)),
    items.map((e) => h('div', {}, `${e.customer} · ${e.contact} · ${e.followUp} · ${e.salesperson}`)));
  $('due').replaceChildren(box('Overdue', overdue, 'alert'), box('Due today', dueToday, 'watch'));

  const rows = [...list].sort((a, b) => a.followUp.localeCompare(b.followUp)).map((e) => {
    const stage = h('select', { 'aria-label': `Stage for ${e.customer}`, onchange: (ev) => update(e.id, { stage: ev.target.value }) },
      STAGES.map((s) => h('option', {}, s)));
    stage.value = e.stage;
    const date = h('input', { type: 'date', value: e.followUp, 'aria-label': `Follow-up date for ${e.customer}`,
      onchange: (ev) => { if (ev.target.value) update(e.id, { followUp: ev.target.value }); } });
    return { cells: [e.customer, e.contact, e.salesperson, e.mode, `${e.origin} → ${e.destination}`, e.volume, date, stage] };
  });
  $('enquiry-list').replaceChildren(rows.length
    ? table(['Customer', 'Contact', 'Salesperson', 'Mode', 'Lane', 'Volume', 'Follow-up', 'Stage'], rows, { textCols: [0, 1, 2, 3, 4, 5] })
    : h('p', { class: 'muted' }, 'No enquiries yet.'));
}

$('enquiry-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.target;
  const data = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()]));
  if (Object.values(data).some((v) => !v)) return alert('Please fill in every field.');
  if (save([...load(), { ...data, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, stage: 'New', createdAt: new Date().toISOString() }])) {
    form.reset();
    render();
  }
});

// Keep other tabs, and a tab left open overnight, up to date.
window.addEventListener('storage', render);
window.addEventListener('focus', render);
render();
