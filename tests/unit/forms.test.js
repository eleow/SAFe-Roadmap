'use strict';
// forms.js: the item dialog's HTML (escaping, fields per kind and view) and reading its values back.
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample, untouched } = require('../helpers/fixtures');

const HOSTILE = '<img src=x onerror=alert(1)> "><script>alert(2)</script> \'-alert(3)-\' &amp;';
const find = (d, kind, id) => M.findItem(d, kind, id);

// Element and attribute names in real tags (same approach as render.test.js).
const ALLOWED_TAGS = ['b', 'br', 'button', 'div', 'fieldset', 'h2', 'input', 'label', 'legend', 'option', 'select', 'small', 'span', 'textarea', 'ul'];
const ALLOWED_ATTRS = ['aria-describedby', 'aria-label', 'autocomplete', 'checked', 'class', 'disabled', 'hidden', 'id', 'max', 'maxlength', 'min', 'placeholder',
  'role', 'aria-live', 'selected', 'spellcheck', 'type', 'value'];
function assertOnlyOurMarkup(out, label) {
  const tags = new Set();
  const attrs = new Set();
  for (const m of out.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z-]+(?:="[^"<>]*")?)*)\s*\/?>/g)) {
    tags.add(m[1].toLowerCase());
    for (const a of m[2].matchAll(/\s+([a-zA-Z-]+)(?:="[^"]*")?/g)) attrs.add(a[1]);
  }
  const stripped = out.replace(/<\/?[a-zA-Z][a-zA-Z0-9]*(?:\s+[a-zA-Z-]+(?:="[^"<>]*")?)*\s*\/?>/g, '');
  assert.doesNotMatch(stripped, /[<>"]/, label + ': stray angle bracket or quote outside a tag');
  assert.deepEqual([...tags].filter((t) => !ALLOWED_TAGS.includes(t)), [], label + ': unexpected element');
  assert.deepEqual([...attrs].filter((a) => !ALLOWED_ATTRS.includes(a)), [], label + ': unexpected attribute');
}

function hostile() {
  const d = sample();
  d.pis[0].name = HOSTILE;
  d.fundingSources[0].name = HOSTILE;
  d.epics[0].name = HOSTILE;
  d.epics[0].description = HOSTILE;
  d.epics[0].jiraKey = HOSTILE;
  d.features[0].name = HOSTILE;
  d.features[0].description = HOSTILE;
  d.features[0].jiraKey = HOSTILE;
  d.milestones[0].name = HOSTILE;
  d.milestones[0].description = HOSTILE;
  return d;
}

// ---------- HTML ----------

test('every piece of user text in the item form is escaped, for every kind and view', () => {
  const d = hostile();
  const cases = [['epic', 'EP1'], ['feature', 'F1'], ['milestone', 'M1']];
  for (const view of ['single', '3pi']) {
    for (const [kind, id] of cases) {
      for (const isNew of [false, true]) {
        const out = M.itemFormHtml(d, kind, find(d, kind, id), { isNew, view });
        assert.doesNotMatch(out, /<img|<script/i, kind + ' ' + view);
        assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;'), kind + ': the text is still shown, escaped');
        assertOnlyOurMarkup(out, kind + ' ' + view);
      }
    }
  }
});

test('status and the IP warning appear in the Single PI view only', () => {
  const d = sample();
  const f = find(d, 'feature', 'T1'); // ends 2027-01-29, inside PI 07's IP sprint
  const single = M.itemFormHtml(d, 'feature', f, { view: 'single' });
  assert.match(single, /id="f-status"/);
  assert.match(single, /id="f-ipw">/, 'warning shown (not hidden) for an IP overlap');
  const other = M.itemFormHtml(d, 'feature', f, { view: '3pi' });
  assert.doesNotMatch(other, /f-status|f-ipw/);
  const noOverlap = M.itemFormHtml(d, 'feature', find(d, 'feature', 'F2'), { view: 'single' });
  assert.match(noOverlap, /id="f-ipw" hidden/);
  assert.doesNotMatch(M.itemFormHtml(d, 'milestone', find(d, 'milestone', 'M1'), { view: 'single' }), /f-status/);
});

test('the form shows the item as it is: kind fields, selected options, checked epics', () => {
  const d = sample();
  const epic = M.itemFormHtml(d, 'epic', find(d, 'epic', 'EP1'), { view: '3pi' });
  assert.match(epic, /<select id="f-start-pi"><option value="0" selected>/);
  assert.match(epic, /<select id="f-end-pi">.*<option value="1" selected>PI 08/);
  assert.match(epic, /Linked features and enablers.*F1 .*F2 .*F3 /);
  assert.match(epic, /id="f-delete"/);
  assert.doesNotMatch(M.itemFormHtml(d, 'epic', find(d, 'epic', 'EP1'), { isNew: true }), /f-delete|Linked features/);

  const f = M.itemFormHtml(d, 'feature', find(d, 'feature', 'F2'), { view: '3pi' });
  assert.match(f, /value="EP1" checked/);
  assert.doesNotMatch(f, /value="EP2" checked/);
  assert.match(f, /<option value="M2" selected>/);
  assert.match(f, /id="f-start" value="2027-02-01"/);
  assert.match(f, />Save</);
  assert.match(M.itemFormHtml(d, 'feature', find(d, 'feature', 'F2'), { isNew: true }), />Add</);

  const m = M.itemFormHtml(d, 'milestone', find(d, 'milestone', 'M2'), {});
  assert.match(m, /<option value="deliverable" selected>/);
  assert.match(m, /id="f-date" value="2027-05-14"/);
});

test('dialog titles name the kind of item', () => {
  const d = sample();
  assert.equal(M.itemDialogTitle('feature', find(d, 'feature', 'T1'), false), 'Edit technical enabler');
  assert.equal(M.itemDialogTitle('feature', find(d, 'feature', 'F1'), true), 'New feature');
  assert.equal(M.itemDialogTitle('milestone', find(d, 'milestone', 'M2'), false), 'Edit deliverable');
  assert.equal(M.itemDialogTitle('epic', find(d, 'epic', 'EP1'), true), 'New epic');
});

// ---------- reading values ----------

const featureValues = (o) => Object.assign({
  id: 'F2', jiraKey: '', name: 'Name', description: '', fundingSourceId: 'FS1', type: 'F',
  start: '2027-02-01', end: '2027-04-30', needBy: '', milestoneId: '', epicIds: ['EP1']
}, o);

test('readItemForm trims text and turns empty optional fields into null', () => {
  const d = sample();
  const r = untouched(assert, d, () => M.readItemForm(d, 'feature', find(d, 'feature', 'F2'),
    featureValues({ id: ' F2 ', name: '  Renamed  ', jiraKey: ' PROJ-1 ', description: ' x ' }), false));
  assert.deepEqual(r.errors, []);
  assert.equal(r.changes.id, 'F2');
  assert.equal(r.changes.name, 'Renamed');
  assert.equal(r.changes.jiraKey, 'PROJ-1');
  assert.equal(r.changes.description, 'x');
  assert.equal(r.changes.needBy, null);
  assert.equal(r.changes.milestoneId, null);
  assert.equal('status' in r.changes, false, 'status untouched when the field is not shown');
  assert.equal(M.readItemForm(d, 'feature', find(d, 'feature', 'F2'), featureValues({ status: 'dn' }), false).changes.status, 'dn');
});

test('readItemForm explains bad input in plain words', () => {
  const d = sample();
  const f = find(d, 'feature', 'F2');
  const errs = (o) => M.readItemForm(d, 'feature', f, featureValues(o), false).errors;
  assert.match(errs({ id: 'F3' })[0], /already used/);
  assert.match(errs({ id: 'f3' })[0], /already used/, 'ignoring case');
  assert.match(errs({ id: 'has space' })[0], /no spaces/);
  assert.match(errs({ name: '   ' })[0], /Name is required/);
  assert.match(errs({ start: '' })[0], /dates are required/);
  assert.match(errs({ end: '2027-01-01' })[0], /on or after the start/);
  assert.match(errs({ end: '2027-06-10' })[0], /finish within PI 08/);
  assert.match(errs({ jiraKey: 'x'.repeat(41) })[0], /too long/);
  assert.deepEqual(errs({ id: 'F2' }), [], 'an item never clashes with itself');
  // when adding, the draft's id must not clash with anything
  assert.match(M.readItemForm(d, 'feature', f, featureValues(), true).errors[0], /already used/);
});

test('readItemForm: epics take whole PIs from the chosen indices', () => {
  const d = sample();
  const e = find(d, 'epic', 'EP1');
  const base = { id: 'EP1', jiraKey: '', name: 'E', description: '', fundingSourceId: 'FS1' };
  const ok = M.readItemForm(d, 'epic', e, Object.assign({ startPi: '1', endPi: '2' }, base), false);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.changes.start, d.pis[1].start);
  assert.equal(ok.changes.end, d.pis[2].end);
  assert.match(M.readItemForm(d, 'epic', e, Object.assign({ startPi: '2', endPi: '1' }, base), false).errors[0], /cannot be before/);
});

test('readItemForm: milestones need a valid date', () => {
  const d = sample();
  const m = find(d, 'milestone', 'M1');
  const base = { id: 'M1', jiraKey: '', name: 'M', description: '', kind: 'deliverable' };
  const ok = M.readItemForm(d, 'milestone', m, Object.assign({ date: '2027-01-02' }, base), false);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.changes.kind, 'deliverable');
  assert.equal(M.readItemForm(d, 'milestone', m, Object.assign({ date: '' }, base), false).errors.length, 1);
});

test('the form result is accepted by updateItem, and renaming repoints links', () => {
  const d = sample();
  const read = M.readItemForm(d, 'epic', find(d, 'epic', 'EP1'),
    { id: 'EPX', jiraKey: '', name: 'E', description: '', fundingSourceId: 'FS1', startPi: '0', endPi: '1' }, false);
  const r = M.updateItem(d, 'epic', 'EP1', read.changes);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.idChanged, true);
  assert.deepEqual(find(r.data, 'feature', 'F2').epicIds, ['EPX']);
});

// ---------- ID follows the type ----------

test('a generated ID follows the type; a custom or typed ID never changes', () => {
  const d = sample();
  const f1 = find(d, 'feature', 'F1');
  const self = { kind: 'feature', id: 'F1' };
  assert.equal(M.idAfterTypeChange(d, 'F1', f1, 'T', false, self), 'T3');
  assert.equal(M.idAfterTypeChange(d, 'T3', f1, 'F', false, self), 'F1', 'back to the original');
  assert.equal(M.idAfterTypeChange(d, 'F1', f1, 'T', true, self), 'F1', 'the user typed in the ID');
  assert.equal(M.idAfterTypeChange(d, 'PAY-1', f1, 'T', false, self), 'PAY-1', 'a custom ID');
});

// ---------- delete confirmation ----------

test('the delete question warns about features left without an epic or losing a milestone', () => {
  const d = sample();
  const ep4 = M.deleteConfirmText(d, 'epic', 'EP4');
  assert.match(ep4.question, /^Delete epic EP4 "/);
  assert.ok(ep4.lines.some((l) => /^F7 supports only this epic/.test(l)), JSON.stringify(ep4.lines));
  assert.ok(!ep4.lines.some((l) => /F1/.test(l)), 'F1 also supports EP1');
  const m2 = M.deleteConfirmText(d, 'milestone', 'M2');
  assert.ok(m2.lines.some((l) => /^F2 and F5 are linked to this deliverable/.test(l)), JSON.stringify(m2.lines));
  assert.deepEqual(M.deleteConfirmText(d, 'feature', 'F1').lines, ['You can undo this with Ctrl+Z.']);
  assert.equal(M.deleteConfirmText(d, 'feature', 'NOPE'), null);
});

// ---------- the Settings dialog (M9) ----------

test('settingsFormHtml: every field, with the current values, and only our own markup', () => {
  const s = { featureGap: 4, pinnedMaxPercent: 55, newFeatureLength: 'halfpi' };
  const out = M.settingsFormHtml(M.THEMES, 'terminal', s);
  ALLOWED_TAGS.push('output');
  ALLOWED_ATTRS.push('for', 'step');
  try { assertOnlyOurMarkup(out, 'settings'); } finally { ALLOWED_TAGS.pop(); ALLOWED_ATTRS.pop(); ALLOWED_ATTRS.pop(); }
  for (const id of ['set-title', 'theme-select', 'set-gap', 'set-gap-out', 'set-pin', 'set-pin-out', 'set-len', 'set-reset', 'set-close']) {
    assert.equal((out.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, id);
  }
  assert.match(out, /<option value="terminal" selected>Terminal<\/option>/);
  assert.equal((out.match(/ selected>/g) || []).length, 2, 'one theme and one length chosen');
  assert.match(out, /id="set-gap" value="4" type="range" min="0" max="18" step="1"/);
  assert.match(out, /id="set-pin" value="55" type="range" min="30" max="70" step="5"/);
  assert.match(out, />4 px<\/output>/);
  assert.match(out, />55%<\/output>/);
  assert.match(out, /<option value="halfpi" selected>Half a PI<\/option>/);
  assert.match(out, /Whole PI \(up to the IP sprint\)/);
  assert.match(out, /type="submit" class="pri" id="set-close">Close</);
});

test('settingsFormHtml: bad settings are shown as their defaults, and theme labels are escaped', () => {
  const out = M.settingsFormHtml([{ id: 'x"><b', label: HOSTILE }], 'none', { featureGap: 99, pinnedMaxPercent: 'a', newFeatureLength: '?' });
  assert.match(out, /id="set-gap" value="18"/);
  assert.match(out, /id="set-pin" value="70"/);
  assert.match(out, /<option value="2sprints" selected>2 sprints<\/option>/);
  assert.ok(!out.includes('<img') && !out.includes('<script'), 'label escaped');
  assert.ok(out.includes('value="x&quot;&gt;&lt;b"'), 'id escaped');
});

test('the length labels cover every length, and the value text names its unit', () => {
  assert.deepEqual(Object.keys(M.NEW_FEATURE_LENGTH_LABELS), M.NEW_FEATURE_LENGTHS);
  assert.equal(M.settingValueText('featureGap', 0), '0 px');
  assert.equal(M.settingValueText('pinnedMaxPercent', 70), '70%');
});
