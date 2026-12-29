// All cleaning rules live here. Pure functions, no DOM, so they can be unit tested.

// Rates are NOT market rates. Every USD/AED value in the file converts to a round
// multiple of 10 rupees at these rates, so they appear to be the rates used to
// create the data. Finance should confirm them.
export const FX_TO_INR = { INR: 1, USD: 83.0, AED: 22.6 };

// Booking window of the extract ("last 3 months"): 1 Sep - 30 Nov 2026.
const WINDOW_START = '2026-09-01';
const WINDOW_END = '2026-11-30';
// Every unambiguous row is invoiced 3-20 days after booking.
const LAG_MIN = 3;
const LAG_MAX = 20;
// Revenue / cost outside these limits is treated as a typing error (extra zero).
// Normal jobs fall between about 0.78 and 1.35; the bad ones are near 11 or 0.11.
const RATIO_HIGH = 5;
const RATIO_LOW = 0.2;

const NAME_ALIASES = {
  'priya nair': 'Priya Nair',
  'priya n': 'Priya Nair',
  'rahul sharma': 'Rahul Sharma',
  'rahul s': 'Rahul Sharma',
};
const BRANCH_ZONE = {
  Ahmedabad: 'West', Mumbai: 'West', Pune: 'West',
  Delhi: 'North', Jaipur: 'North', Ludhiana: 'North',
  Bengaluru: 'South', Chennai: 'South', Kochi: 'South',
  Bhubaneswar: 'East', Guwahati: 'East', Kolkata: 'East',
};

export function parseCSV(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body
    .filter((r) => r.length === head.length)
    .map((r, i) => ({ line: i + 2, ...Object.fromEntries(head.map((h, j) => [h, r[j]])) }));
}

// Build an ISO date string; returns null for impossible dates.
function iso(day, month, year) {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return d.toISOString().slice(0, 10);
}
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

export function parseDMY(s) {
  if (!s) return null;
  const [d, m, y] = s.split('/').map(Number);
  return iso(d, m, y);
}

// Booking dates are mostly DD/MM/YYYY, but some were typed MM/DD/YYYY.
export function parseBookingDate(s, invoiceISO) {
  const [a, b, y] = s.split('/').map(Number);
  const dmy = iso(a, b, y);
  const mdy = iso(b, a, y);
  const inWindow = (d) => d !== null && d >= WINDOW_START && d <= WINDOW_END;
  const lagOk = (d) => {
    if (!invoiceISO) return true;
    const lag = daysBetween(d, invoiceISO);
    return lag >= LAG_MIN && lag <= LAG_MAX;
  };
  const dmyFits = inWindow(dmy) && lagOk(dmy);
  const mdyFits = inWindow(mdy) && lagOk(mdy) && mdy !== dmy;
  if (dmyFits) return { date: dmy, swapped: false, ambiguous: mdyFits, alternative: mdyFits ? mdy : null };
  if (mdyFits) return { date: mdy, swapped: true, ambiguous: false, alternative: null };
  // Neither reading agrees with the invoice date: keep whichever is in the window.
  return { date: inWindow(dmy) ? dmy : mdy, swapped: !inWindow(dmy), ambiguous: false, alternative: null };
}

const ISSUES = [
  ['duplicates', 'Duplicate rows', 'Excluded',
    'Same job number and every field identical. The first copy is kept.',
    'Stop double submission; make job number unique at entry.'],
  ['cancelledValue', 'Cancelled jobs that still carry revenue and cost', 'Excluded',
    'A cancelled job earns nothing. All cancelled jobs are left out of totals and job counts.',
    'Zero the value, or record a cancellation fee in a separate field.'],
  ['names', 'Salesperson names typed several ways', 'Fixed',
    'Case, double spaces and short forms were merged. All variants sit in one branch (Mumbai), so they are the same person.',
    'Pick salesperson from a list instead of typing.'],
  ['zone', 'Branch filed under the wrong zone', 'Fixed',
    'Pune is West on most rows and North on a few. Zone now comes from the branch.',
    'Do not let users type zone; derive it from branch.'],
  ['swappedDate', 'Booking date typed month-first', 'Fixed',
    'Read as MM/DD when DD/MM is impossible, outside Sep-Nov, or disagrees with the 3-20 day invoice lag.',
    'Use a date picker.'],
  ['ambiguousDate', 'Booking date that could be read either way', 'Flagged',
    'No invoice date to decide. Kept as DD/MM (the majority format). Only the month filter is affected.',
    'Confirm the true booking date.'],
  ['invoiceBeforeBooking', 'Invoice dated before booking', 'Flagged',
    'Neither date can be proved wrong from the file, so both are left as typed. Revenue still counts.',
    'Confirm which date is wrong.'],
  ['currency', 'Revenue and cost in USD or AED', 'Fixed',
    `Converted at USD ${FX_TO_INR.USD} and AED ${FX_TO_INR.AED}. These are inferred from the data, not market rates.`,
    'Record the rate used (or the INR value) on each job.'],
  ['revenueX10', 'Revenue about 10x too high', 'Fixed',
    'Revenue is more than 5x cost and far above other jobs of that mode. Divided by 10.',
    'Verify against the customer invoice. This is an estimate until then.'],
  ['costX10', 'Cost about 10x too high', 'Fixed',
    'Revenue is under 0.2x cost and cost is far above other jobs. Divided by 10.',
    'Verify against the vendor bill. This is an estimate until then.'],
  ['deliveredNoInvoice', 'Delivered but not invoiced', 'Flagged',
    'May be a real billing miss, so it stays in totals and appears in Exceptions.',
    'Raise the invoice, or enter the invoice date if already raised.'],
];

export function cleanShipments(raw) {
  const found = Object.fromEntries(ISSUES.map(([id]) => [id, []]));
  const log = (id, r, detail) => found[id].push({ line: r.line, job_no: r.job_no, branch: r.branch, detail });

  const seen = new Set();
  const jobs = [];
  for (const r of raw) {
    const key = Object.keys(r).filter((k) => k !== 'line').map((k) => r[k]).join('|');
    if (seen.has(key)) { log('duplicates', r, `repeat of job ${r.job_no}`); continue; }
    seen.add(key);

    const flags = [];
    const flag = (id, detail) => { flags.push(id); log(id, r, detail); };

    const trimmed = r.salesperson.trim();
    const salesperson = NAME_ALIASES[trimmed.toLowerCase().replace(/\s+/g, ' ')] ?? trimmed;
    if (salesperson !== r.salesperson) flag('names', `"${r.salesperson}" → "${salesperson}"`);

    const zone = BRANCH_ZONE[r.branch] ?? r.zone;
    if (zone !== r.zone) flag('zone', `${r.branch}: ${r.zone} → ${zone}`);

    const invoiceDate = parseDMY(r.invoice_date);
    const paymentDate = parseDMY(r.payment_date);
    const booking = parseBookingDate(r.booking_date, invoiceDate);
    if (booking.swapped) flag('swappedDate', `${r.booking_date} → ${booking.date}`);
    if (booking.ambiguous) flag('ambiguousDate', `${r.booking_date}: read as ${booking.date}, could be ${booking.alternative}`);
    if (invoiceDate && invoiceDate < booking.date) flag('invoiceBeforeBooking', `booked ${booking.date}, invoiced ${invoiceDate}`);

    const rawRevenue = Number(r.revenue);
    const rawCost = Number(r.cost);
    const rate = FX_TO_INR[r.currency];
    if (rate === undefined) throw new Error(`Unknown currency "${r.currency}" on line ${r.line}`);
    let revenue = Math.round(rawRevenue * rate);
    let cost = Math.round(rawCost * rate);

    const cancelled = r.status === 'Cancelled';
    if (cancelled && (rawRevenue || rawCost)) flag('cancelledValue', `revenue ₹${revenue}, cost ₹${cost}`);
    if (!cancelled && r.currency !== 'INR') flag('currency', `${r.currency} ${rawRevenue} → ₹${revenue}`);
    if (!cancelled && cost > 0 && revenue / cost > RATIO_HIGH) {
      flag('revenueX10', `revenue ₹${revenue} vs cost ₹${cost} → ₹${revenue / 10}`);
      revenue /= 10;
    }
    if (!cancelled && cost > 0 && revenue / cost < RATIO_LOW) {
      flag('costX10', `cost ₹${cost} vs revenue ₹${revenue} → ₹${cost / 10}`);
      cost /= 10;
    }
    if (r.status === 'Delivered' && !invoiceDate) flag('deliveredNoInvoice', `booked ${booking.date}, ₹${revenue}`);

    jobs.push({
      jobNo: r.job_no, bookingDate: booking.date, month: booking.date.slice(0, 7),
      branch: r.branch, zone, salesperson, customer: r.customer.trim(),
      mode: r.mode, direction: r.direction, origin: r.origin, destination: r.destination,
      revenue, cost, gp: revenue - cost, invoiceDate, paymentDate, status: r.status, cancelled, flags,
    });
  }

  const issues = ISSUES.map(([id, title, action, how, branchAction]) => ({
    id, title, action, how, branchAction, rows: found[id],
  }));
  return { jobs, issues };
}

// Headline totals after each cleaning step, so the effect of every rule is visible.
export function bridge(raw, jobs) {
  const sum = (rows, rev, cost) => {
    const revenue = rows.reduce((t, r) => t + rev(r), 0);
    return { revenue, gp: revenue - rows.reduce((t, r) => t + cost(r), 0), rows: rows.length };
  };
  const num = (k) => (r) => Number(r[k]);
  const inr = (k) => (r) => Math.round(Number(r[k]) * FX_TO_INR[r.currency]);
  const seen = new Set();
  const unique = raw.filter((r) => {
    const key = Object.keys(r).filter((k) => k !== 'line').map((k) => r[k]).join('|');
    return seen.has(key) ? false : seen.add(key);
  });
  const live = unique.filter((r) => r.status !== 'Cancelled');
  const liveJobs = jobs.filter((j) => !j.cancelled);
  return [
    { step: 'Raw file, added up as typed', ...sum(raw, num('revenue'), num('cost')) },
    { step: 'Remove duplicate rows', ...sum(unique, num('revenue'), num('cost')) },
    { step: 'Exclude cancelled jobs', ...sum(live, num('revenue'), num('cost')) },
    { step: 'Convert USD and AED to INR', ...sum(live, inr('revenue'), inr('cost')) },
    { step: 'Correct 10x revenue errors', ...sum(liveJobs.map((j, i) => ({ revenue: j.revenue, cost: inr('cost')(live[i]) })), (j) => j.revenue, (j) => j.cost) },
    { step: 'Correct 10x cost errors (clean)', ...sum(liveJobs, (j) => j.revenue, (j) => j.cost) },
  ];
}
