import { test } from 'node:test';
import assert from 'node:assert/strict';
import { followUps, localToday } from '../js/followups.js';

test('only open enquiries are overdue or due today', () => {
  const e = (stage, followUp) => ({ stage, followUp });
  const list = [e('New', '2026-12-01'), e('Quoted', '2026-12-10'), e('Won', '2026-12-01'), e('Lost', '2026-12-10'), e('New', '2026-12-11')];
  const { overdue, dueToday } = followUps(list, '2026-12-10');
  assert.deepEqual(overdue.map((x) => x.followUp), ['2026-12-01']);
  assert.deepEqual(dueToday.map((x) => x.stage), ['Quoted']);
});

test('today uses the local calendar date', () => {
  assert.equal(localToday(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
});
