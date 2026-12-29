import { daysBetween } from './clean.js';

export const OVERDUE_DAYS = 60;

export function filterJobs(jobs, f, ignore = []) {
  return jobs.filter((j) => !j.cancelled &&
    ['month', 'zone', 'branch', 'salesperson', 'mode', 'direction']
      .every((k) => ignore.includes(k) || !f[k] || j[k] === f[k]));
}

export const isOverdue = (j, asOf) =>
  Boolean(j.invoiceDate) && !j.paymentDate && daysBetween(j.invoiceDate, asOf) > OVERDUE_DAYS;

export function summarise(jobs, asOf) {
  let revenue = 0, gp = 0, invoiced = 0, payDays = 0, paid = 0, overdue = 0, overdueValue = 0;
  for (const j of jobs) {
    revenue += j.revenue;
    gp += j.gp;
    if (j.invoiceDate) invoiced += j.revenue;
    if (j.invoiceDate && j.paymentDate) { payDays += daysBetween(j.invoiceDate, j.paymentDate); paid++; }
    if (isOverdue(j, asOf)) { overdue++; overdueValue += j.revenue; }
  }
  return {
    jobs: jobs.length, revenue, gp, invoiced, paid, overdue, overdueValue,
    gpPct: revenue ? (gp / revenue) * 100 : null,
    avgPayDays: paid ? payDays / paid : null,
  };
}

export function groupBy(jobs, key, asOf) {
  const groups = new Map();
  for (const j of jobs) {
    if (!groups.has(j[key])) groups.set(j[key], []);
    groups.get(j[key]).push(j);
  }
  return [...groups].map(([name, list]) => ({ name, list, ...summarise(list, asOf) }));
}

export function exceptions(jobs, asOf) {
  return {
    negative: jobs.filter((j) => j.gp < 0).sort((a, b) => a.gp - b.gp),
    overdue: jobs.filter((j) => isOverdue(j, asOf)).sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate)),
    uninvoiced: jobs.filter((j) => j.status === 'Delivered' && !j.invoiceDate).sort((a, b) => b.revenue - a.revenue),
  };
}
