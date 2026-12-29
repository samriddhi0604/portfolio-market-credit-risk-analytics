export const STAGES = ['New', 'Quoted', 'Won', 'Lost'];
const OPEN = ['New', 'Quoted'];

// Today's date in the user's own time zone (toISOString would give the UTC date).
export function localToday(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function followUps(enquiries, today) {
  const open = enquiries.filter((e) => OPEN.includes(e.stage)).sort((a, b) => a.followUp.localeCompare(b.followUp));
  return { overdue: open.filter((e) => e.followUp < today), dueToday: open.filter((e) => e.followUp === today) };
}
