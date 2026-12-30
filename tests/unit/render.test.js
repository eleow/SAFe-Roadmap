'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample } = require('../helpers/fixtures');

const html = (view, start = 0, d = sample()) => M.boardHtml(M.buildBoard(d, view, start, 6));
const count = (text, re) => (text.match(re) || []).length;

// What a browser would see as REAL markup: the element names and attribute names inside actual tags.
// Escaped user text cannot contain a quote or angle bracket, so a tag always ends at the first ">" and a
// quoted value always ends at the first '"'. Text that merely LOOKS like an attribute (inside a value, or
// between tags) is therefore never mistaken for one.
const ALLOWED_TAGS = ['b', 'br', 'button', 'div', 'path', 'small', 'span', 'svg'];   // svg and path: the fixed icons of the row-label buttons
const ALLOWED_ATTRS = ['class', 'style', 'title', 'type', 'viewBox', 'd', 'aria-hidden', 'aria-label', 'data-add', 'data-pin', 'aria-pressed', 'data-kind', 'data-id', 'data-nb', 'data-lane', 'tabindex'];
function markup(out) {
  const tags = new Set();
  const attrs = new Set();
  const unparsed = [];
  for (const m of out.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z-]+(?:="[^"<>]*")?)*)\s*\/?>/g)) {
    tags.add(m[2].toLowerCase());
    for (const a of m[3].matchAll(/\s+([a-zA-Z-]+)(?:="[^"]*")?/g)) attrs.add(a[1]);
  }
  // every "<" in the output must have been consumed as part of a well-formed tag above
  const stripped = out.replace(/<\/?[a-zA-Z][a-zA-Z0-9]*(?:\s+[a-zA-Z-]+(?:="[^"<>]*")?)*\s*\/?>/g, '');
  if (/[<>"]/.test(stripped)) unparsed.push(stripped.match(/.{0,30}[<>"].{0,30}/)[0]);
  return { tags: [...tags].sort(), attrs: [...attrs].sort(), unparsed };
}
function assertOnlyOurMarkup(out, label) {
  const k = markup(out);
  assert.deepEqual(k.unparsed, [], `${label}: stray angle bracket or quote outside a tag`);
  assert.deepEqual(k.tags.filter((t) => !ALLOWED_TAGS.includes(t)), [], `${label}: unexpected element`);
  assert.deepEqual(k.attrs.filter((a) => !ALLOWED_ATTRS.includes(a)), [], `${label}: unexpected attribute`);
}

test('the board has the five rows in the agreed order', () => {
  const h = html('3pi');
  const order = ['Month / Year', '>PI<', 'Milestones &amp; deliverables', '>Epics<', 'Features &amp; Enablers'].map((s) => h.indexOf(s));
  assert.ok(order.every((i) => i >= 0), JSON.stringify(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal(count(h, /<div class="row"/g), 5);
});

test('every item is drawn once, with its kind and id', () => {
  const h = html('3pi');
  for (const e of sample().epics) assert.equal(count(h, new RegExp(`data-kind="epic" data-id="${e.id}"`, 'g')), 1, e.id);
  for (const f of sample().features) assert.equal(count(h, new RegExp(`data-kind="feature" data-id="${f.id}"`, 'g')), 1, f.id);
  for (const m of sample().milestones) assert.equal(count(h, new RegExp(`data-kind="milestone" data-id="${m.id}"`, 'g')), 1, m.id);
});

test('the id is shown for epics, features and enablers alike', () => {
  const h = html('3pi');
  for (const id of ['EP1', 'F1', 'T1', 'T2']) assert.ok(h.includes(`<span class="ty">${id}</span>`), id);
});

test('technical enablers are marked hatched and features are not', () => {
  const h = html('3pi');
  assert.match(h, /class="bar feat T" data-kind="feature" data-id="T1"/);
  assert.match(h, /class="bar feat" data-kind="feature" data-id="F1"/);
});

test('status icons appear only in the single view', () => {
  assert.ok(html('single').includes('class="ic dn"'));
  assert.equal(html('3pi').includes('class="ic '), false);
  assert.equal(html('product').includes('class="ic '), false);
});

test('feature bars wrap their text: they carry the wrapping class and their lane, and the id and name are never truncated', () => {
  const d = sample();
  d.features[0].name = 'A very long feature name that would never fit inside a narrow bar on the product view';
  const out = M.boardHtml(M.buildBoard(d, 'product', 0, 6));
  assert.match(out, /class="bar feat" data-kind="feature" data-id="F1" data-lane="\d+"/);
  assert.ok(out.includes('A very long feature name that would never fit inside a narrow bar on the product view'), 'the full name is in the page');
  assert.ok(out.includes('feat-track'), 'the feature row is marked so main.js can fit its lanes');
  assert.doesNotMatch(out, /…/, 'no ellipsis is ever written into the text');
  // epics keep the one-line style (only features and enablers wrap)
  assert.match(out, /class="bar" data-kind="epic"/);
});

test('a feature bar keeps its ID badge outside the part that is hidden when the bar is too narrow', () => {
  const out = html('3pi');
  const bar = out.match(/<div class="bar feat" data-kind="feature" data-id="F2"[^>]*>[^]*?<\/div>/)[0];
  const badgeAt = bar.indexOf('<span class="ty">F2</span>');
  const restAt = bar.indexOf('<span class="rest">');
  assert.ok(badgeAt > 0 && restAt > badgeAt, 'badge comes first and is not inside the hideable part');
  assert.ok(bar.slice(restAt).includes('Dashboard widgets'), 'the name is inside the hideable part');
  // check only the content between the opening tag and the hideable part
  const visible = bar.slice(bar.indexOf('>') + 1, restAt);
  assert.equal(visible.includes('Dashboard widgets'), false, 'the name is not outside it');
});

test('LATE and IP flags are inside the hideable part; the full details are in the hover tooltip (inspect.js)', () => {
  const late = html('single', 1).match(/<div class="bar feat" data-kind="feature" data-id="F5"[^>]*>[^]*?<\/div>/)[0];
  assert.ok(late.indexOf('class="late"') > late.indexOf('<span class="rest">'));
  assert.ok(late.includes('class="ipw"'));
  assert.equal(late.slice(0, late.indexOf('>')).includes('title='), false, 'no native title on the bar: it would show a second tooltip on top of ours');
});

test('every board item can be focused with the keyboard', () => {
  const out = html('3pi');
  const items = out.match(/<div class="(?:bar|ms)[^"]*" data-kind="[^"]+" data-id="[^"]*"[^>]*>/g);
  assert.ok(items.length >= 10);
  items.forEach((tag) => assert.match(tag, /tabindex="0"/));
});

test('every need-by marker names its lane so it can follow its bar when lanes move', () => {
  const out = html('3pi');
  assert.equal(count(out, /class="nb[^"]*" data-nb="[^"]+" data-lane="\d+"/g), 4);
});

test('the LATE tag, IP warning and need-by markers are drawn', () => {
  const pi8 = html('single', 1);
  assert.ok(pi8.includes('class="late"'));
  assert.match(pi8, /class="nb late" data-nb="F5"/);
  assert.match(pi8, /class="nb" data-nb="F2"/);
  const pi7 = html('single', 0);
  assert.ok(pi7.includes('class="ipw"'));
  assert.equal(html('3pi').includes('class="ipw"'), false);
});

test('the single view draws sprint cells and the IP band; other views do not', () => {
  const single = html('single', 0);
  assert.equal(count(single, /class="cell sp ip"/g), 1);
  assert.ok(single.includes('class="ipband"'));
  assert.ok(single.includes('>S7<'));
  const three = html('3pi');
  assert.equal(three.includes('class="ipband"'), false);
  assert.equal(three.includes('>S1<'), false);
});

test('empty ranges say so', () => {
  const h = html('single', 5);
  assert.ok(h.includes('No epics in this range'));
  assert.ok(h.includes('No features or enablers in this range'));
});

test('clipped bars show an arrow on the clipped side', () => {
  const h = html('single', 1);
  assert.ok(h.includes('‹ ')); // EP1 started in an earlier PI
  assert.ok(html('single', 0).includes(' ›')); // EP1 continues past PI 07
});

// ---------- the safety rules ----------
const HOSTILE = '<img src=x onerror=alert(1)> "><script>alert(2)</script> \'-alert(3)-\' &amp;';

function hostileRoadmap() {
  const d = sample();
  d.title = HOSTILE;
  d.pis[0].name = HOSTILE;
  d.fundingSources[0].name = HOSTILE;
  d.epics[0].name = HOSTILE;
  d.epics[0].description = HOSTILE;
  d.epics[0].jiraKey = HOSTILE;
  d.features[0].name = HOSTILE;
  d.features[1].name = HOSTILE;
  d.milestones[0].name = HOSTILE;
  return d;
}

test('user text is escaped everywhere: names, PI names, funding names, ids', () => {
  const d = hostileRoadmap();
  for (const v of ['single', '3pi', 'product']) {
    const model = M.buildBoard(d, v, 0, 6);
    const out = M.boardHtml(model) + M.legendHtml(model);
    assert.doesNotMatch(out, /<img/i, v);
    assert.doesNotMatch(out, /<script/i, v);
    // the hostile text is still there, but only as harmless escaped text (the angle brackets are gone)
    assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;'), v + ': escaped text should be visible, not removed');
    // and the page contains only elements and attributes the app wrote itself (so no onerror= on a real tag)
    assertOnlyOurMarkup(out, v);
  }
});

test('even an id that validation would reject cannot break out of the page', () => {
  // Validated data only allows letters, digits, dots, dashes and underscores in ids. Rendering must still be safe
  // if a bad id ever got through, so this puts hostile ids straight into the data, bypassing validation.
  const d = sample();
  d.epics[0].id = '"><script>alert(1)</script>';
  d.features[0].id = '" onmouseover="alert(2)';
  d.milestones[0].id = '"><img src=x onerror=alert(3)>';
  d.features[1].jiraKey = HOSTILE;
  const model = M.buildBoard(d, '3pi', 0, 6);
  const out = M.boardHtml(model);
  assert.doesNotMatch(out, /<script/i);
  assert.doesNotMatch(out, /<img/i);
  assert.doesNotMatch(out, /" onmouseover="/); // the closing quote of the attribute value was escaped
  assertOnlyOurMarkup(out, 'hostile ids');
  assert.ok(out.includes('data-id="&quot; onmouseover=&quot;alert(2)"'), 'the id is kept as harmless text inside its attribute');
});

test('the markup checker itself catches a real injection (guards the test above)', () => {
  const rejects = (out) => { try { assertOnlyOurMarkup(out, 'x'); return false; } catch (e) { return true; } };
  assert.equal(rejects('<div class="x" onmouseover="alert(1)">hi</div>'), true, 'event-handler attribute');
  assert.equal(rejects('<div><img src=x></div>'), true, 'unexpected element');
  assert.equal(rejects('<div><img src="x"></div>'), true, 'unexpected element, quoted');
  assert.equal(rejects('<div>a "><script>x</script></div>'), true, 'break-out followed by a script');
  assert.equal(rejects('<div class="a" style="left:1%">ok</div>'), false, 'our own markup passes');
  assert.equal(rejects('<div class="a">&quot; onmouseover=&quot;x</div>'), false, 'text that only LOOKS like an attribute passes');
});

test('the rendered page contains no tag or attribute the app did not write itself', () => {
  const d = hostileRoadmap();
  const model = M.buildBoard(d, '3pi', 0, 6);
  const out = M.boardHtml(model) + M.legendHtml(model);
  assertOnlyOurMarkup(out, 'board and legend');
  assert.deepEqual(markup(out).tags, ['b', 'br', 'button', 'div', 'path', 'small', 'span', 'svg']);
});

test('attribute values cannot be broken out of with quotes', () => {
  const d = sample();
  d.epics[0].id = 'EP1'; // ids are restricted by validation; names are free text
  d.epics[0].name = '" onmouseover="alert(1)';
  const out = M.boardHtml(M.buildBoard(d, '3pi', 0, 6));
  assert.doesNotMatch(out, /" onmouseover="/);
  assert.match(out, /&quot; onmouseover=&quot;alert\(1\)/);
});

test('styles only ever contain numbers and validated colours', () => {
  const d = hostileRoadmap();
  d.fundingSources[1].colour = 'red;background:url(javascript:alert(1))'; // not valid data, but rendering must stay safe
  const out = M.boardHtml(M.buildBoard(d, '3pi', 0, 6));
  for (const style of [...out.matchAll(/style="([^"]*)"/g)].map((m) => m[1])) {
    assert.match(style, /^(?:(?:left|width|top|height):-?[\d.]+(?:%|px)|z-index:\d{1,3}|background(?:-color)?:#[0-9a-f]{6}|color:#[0-9a-f]{6})(?:;(?:(?:left|width|top|height):-?[\d.]+(?:%|px)|z-index:\d{1,3}|background(?:-color)?:#[0-9a-f]{6}|color:#[0-9a-f]{6}))*$/, style);
  }
  assert.doesNotMatch(out, /javascript:/i);
});

test('output is stable: same input, same text', () => {
  assert.equal(html('3pi'), html('3pi'));
});

test('legend lists funding sources and explains the view-specific marks', () => {
  const single = M.legendHtml(M.buildBoard(sample(), 'single', 0, 6));
  assert.ok(single.includes('Fill = funding source'));
  assert.ok(single.includes('Not started') && single.includes('At risk'));
  assert.ok(single.includes('Innovation and Planning sprint'));
  for (const name of ['B1', 'B2', 'B3', 'B4', 'B5']) assert.ok(single.includes(name));
  const three = M.legendHtml(M.buildBoard(sample(), '3pi', 0, 6));
  assert.ok(three.includes('Status is shown in the Single PI view only'));
  assert.equal(three.includes('Innovation and Planning sprint'), false);
});

test('optionsHtml marks the selected option and escapes labels', () => {
  const out = M.optionsHtml({ options: [{ value: 0, label: '<b>', selected: false }, { value: 1, label: 'PI 08', selected: true }] });
  assert.equal(out, '<option value="0">&lt;b&gt;</option><option value="1" selected>PI 08</option>');
});

test('epics and features have a resize handle on each edge, except an edge cut off by the visible range', () => {
  const out = html('single', 0);
  const bar = (kind, id) => out.match(new RegExp('<div class="bar[^"]*" data-kind="' + kind + '" data-id="' + id + '"[^>]*>[^]*?</div>'))[0];
  const whole = bar('epic', 'EP4');          // PI 07 only: fully visible
  assert.ok(whole.includes('<span class="h hs"></span>') && whole.includes('<span class="h he"></span>'));
  const cut = bar('epic', 'EP1');            // PI 07 to PI 08: its end is off screen
  assert.ok(cut.includes('class="h hs"'));
  assert.equal(cut.includes('class="h he"'), false);
  const later = html('single', 1).match(/<div class="bar" data-kind="epic" data-id="EP1"[^>]*>[^]*?<\/div>/)[0];
  assert.equal(later.includes('class="h hs"'), false, 'in PI 08 its start is off screen');
  assert.ok(later.includes('class="h he"'));
  const f = bar('feature', 'T1');
  assert.ok(f.includes('class="h hs"') && f.includes('class="h he"'));
  assert.ok(f.indexOf('class="h hs"') > f.indexOf('<span class="rest">'), 'handles are not inside the part a compact bar hides');
  assert.equal(count(out, /data-kind="milestone"[^>]*>(?:(?!<\/div>)[^])*class="h /g), 0, 'milestones cannot be resized');
});
