'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample, untouched } = require('../helpers/fixtures');

// ---------- selection highlight ----------
test('selectionKeys: the selected item plus everything linked to it', () => {
  const d = sample();
  assert.deepEqual(M.selectionKeys(d, { kind: 'feature', id: 'F2' }), ['feature:F2', 'epic:EP1', 'milestone:M2']);
  assert.deepEqual(M.selectionKeys(d, { kind: 'epic', id: 'EP4' }), ['epic:EP4', 'feature:F1', 'feature:F7']);
  assert.deepEqual(M.selectionKeys(d, { kind: 'milestone', id: 'M2' }), ['milestone:M2', 'feature:F2', 'feature:F5']);
});

test('selectionKeys: nothing selected, or an item that no longer exists, highlights nothing', () => {
  const d = sample();
  assert.deepEqual(M.selectionKeys(d, null), []);
  assert.deepEqual(M.selectionKeys(d, { kind: 'feature', id: 'GONE' }), []);
  assert.deepEqual(M.selectionKeys(d, { kind: 'toString', id: 'x' }), []);
  assert.deepEqual(M.selectionKeys(d, { kind: 'epic' }), []);
});

// ---------- need-by connectors ----------
test('connectorPairs: a feature draws its own; a milestone draws one per linked feature; epics none', () => {
  const d = sample();
  assert.deepEqual(M.connectorPairs(d, 'feature', 'F2'), [{ featureId: 'F2', milestoneId: 'M2', late: false }]);
  assert.deepEqual(M.connectorPairs(d, 'milestone', 'M2').map((p) => p.featureId), ['F2', 'F5']);
  assert.deepEqual(M.connectorPairs(d, 'epic', 'EP1'), []);
  assert.deepEqual(M.connectorPairs(d, 'feature', 'F1'), [], 'F1 has no need-by date');
  assert.deepEqual(M.connectorPairs(d, 'feature', 'GONE'), []);
});

test('connectorPairs: marks a late feature, and skips one with a need-by date but no milestone', () => {
  const d = sample();
  d.features.find((f) => f.id === 'F5').end = '2027-05-28';
  d.features.find((f) => f.id === 'F5').needBy = '2027-05-14';
  assert.equal(M.connectorPairs(d, 'feature', 'F5')[0].late, true);
  d.features.find((f) => f.id === 'F2').milestoneId = null;
  assert.deepEqual(M.connectorPairs(d, 'feature', 'F2'), []);
});

// ---------- tooltip ----------
test('tooltip for a feature in the single view: id, name, type, PI, dates, funding, status, need-by, warnings, description', () => {
  const t = M.tooltipHtml(sample(), 'single', 'feature', 'F5');
  assert.match(t, /^<b>F5 Payment gateway adapter<\/b> \(feature\)<br>PI 08 · 8 Feb 2027 - 28 May 2027<br>Funding: B2<br>Status: At risk<br>Need-by: 14 May 2027 \(for Compliance audit\)/);
  assert.match(t, /Planned in the IP sprint \(allowed\)/);
  assert.match(t, /Finishes 14 days after need-by/);
});

test('tooltip: status and the IP warning appear only in the single view; enablers say so', () => {
  const d = sample();
  const three = M.tooltipHtml(d, '3pi', 'feature', 'T1');
  assert.ok(!three.includes('Status:') && !three.includes('IP sprint'));
  const single = M.tooltipHtml(d, 'single', 'feature', 'T1');
  assert.ok(single.includes('Status: In progress') && single.includes('IP sprint') && single.includes('(technical enabler)'));
  assert.ok(single.includes('Jira: PLAT-17'));
});

test('tooltip for epics, milestones and deliverables', () => {
  const d = sample();
  assert.match(M.tooltipHtml(d, 'single', 'epic', 'EP1'), /^<b>EP1 Customer Portal v2<\/b> \(epic\)<br>PI 07 - PI 08 · 1 Oct 2026 - 31 May 2027<br>Funding: B1<br>Status: In progress<br>Jira: PORTAL-100/);
  assert.match(M.tooltipHtml(d, '3pi', 'milestone', 'M1'), /^<b>M1 Beta launch<\/b> \(milestone\)<br>22 Jan 2027/);
  assert.match(M.tooltipHtml(d, '3pi', 'milestone', 'M2'), /\(deliverable\)/);
});

test('tooltip: a long description is cut at 300 characters; a missing item gives nothing', () => {
  const d = sample();
  d.features[0].description = 'x'.repeat(400);
  const t = M.tooltipHtml(d, '3pi', 'feature', 'F1');
  assert.ok(t.includes('<div class="tdesc">' + 'x'.repeat(300) + '…</div>'));
  assert.equal(M.tooltipHtml(d, '3pi', 'feature', 'GONE'), '');
  assert.equal(M.tooltipHtml(d, '3pi', 'pi', 'PI 07'), '');
});

test('tooltip: every piece of user text is escaped, so it can never become markup', () => {
  const d = sample();
  const evil = '"><img src=x onerror=alert(1)>';
  const f = d.features[0];
  f.name = evil; f.description = evil; f.jiraKey = evil;
  d.fundingSources.find((s) => s.id === f.fundingSourceId).name = evil;
  d.milestones[1].name = evil;
  for (const view of ['single', '3pi']) {
    for (const [kind, id] of [['feature', f.id], ['feature', 'F2'], ['milestone', 'M2']]) {
      const t = M.tooltipHtml(d, view, kind, id);
      assert.equal(/<img/i.test(t), false, `${view} ${kind} ${id}`);
      assert.equal(t.replace(/<\/?(?:b|br|div|span)(?: class="[a-z-]+")?>/g, '').includes('<'), false, `${view} ${kind} ${id}: stray <`);
    }
  }
});

test('inspect functions never change their input', () => {
  const d = sample();
  untouched(assert, d, () => M.selectionKeys(d, { kind: 'epic', id: 'EP1' }));
  untouched(assert, d, () => M.connectorPairs(d, 'milestone', 'M2'));
  untouched(assert, d, () => M.tooltipHtml(d, 'single', 'feature', 'F5'));
  untouched(assert, d, () => M.nudgeDelta(d, 'feature', 'F2', 'single', 1, false));
});

// ---------- keyboard nudge ----------
test('nudge: milestones move by a day (a week with Shift); features outside the single view move by a week (two with Shift)', () => {
  const d = sample();
  assert.equal(M.nudgeDelta(d, 'milestone', 'M1', 'single', 1, false), 1);
  assert.equal(M.nudgeDelta(d, 'milestone', 'M1', 'single', -1, true), -7);
  assert.equal(M.nudgeDelta(d, 'feature', 'F2', '3pi', 1, false), 7);
  assert.equal(M.nudgeDelta(d, 'feature', 'F2', 'product', -1, true), -14);
});

test('nudge: an epic moves one whole PI, and not past the first or last PI', () => {
  const d = sample();
  assert.equal(M.nudgeDelta(d, 'epic', 'EP4', '3pi', 1, false), 123); // 1 Oct 2026 -> 1 Feb 2027
  assert.equal(M.nudgeDelta(d, 'epic', 'EP4', '3pi', -1, false), 0);
  const r = M.dragPreview(d, 'epic', 'EP4', '3pi', 'move', 123);
  assert.deepEqual([r.data.epics.find((e) => e.id === 'EP4').start, r.data.epics.find((e) => e.id === 'EP4').end], ['2027-02-01', '2027-05-31']);
});

test('nudge: a feature in the single view goes to the start of the next sprint, and the drag rules land it there', () => {
  const d = sample();
  const grid = M.sprintGrid(d.pis);
  // F6 starts 7 Jun, inside sprint 1 of PI 09 (1 to 14 Jun), and leaves room before the end of the PI
  // (T1 spans the whole of PI 07, so it cannot move at all)
  const f = d.features.find((x) => x.id === 'F6');
  const k = grid.findIndex((g) => g.s <= M.dayNumber(f.start) && M.dayNumber(f.start) <= g.e);
  const delta = M.nudgeDelta(d, 'feature', 'F6', 'single', 1, false);
  assert.equal(delta, grid[k + 1].s - M.dayNumber(f.start));
  assert.equal(delta, 8);
  const moved = M.dragPreview(d, 'feature', 'F6', 'single', 'move', delta).data.features.find((x) => x.id === 'F6');
  assert.equal(M.dayNumber(moved.start), grid[k + 1].s);
  // pressing again goes one more sprint, a whole sprint (14 days) from there
  const again = M.nudgeDelta(M.dragPreview(d, 'feature', 'F6', 'single', 'move', delta).data, 'feature', 'F6', 'single', 1, false);
  assert.equal(again, 14);
});

test('nudge: 0 at the ends and for items that do not exist', () => {
  const d = sample();
  assert.equal(M.nudgeDelta(d, 'feature', 'GONE', 'single', 1, false), 0);
  const first = M.sprintGrid(d.pis)[0];
  d.features.find((x) => x.id === 'F1').start = M.isoFromDay(first.s);
  assert.equal(M.nudgeDelta(d, 'feature', 'F1', 'single', -1, false), 0);
});
