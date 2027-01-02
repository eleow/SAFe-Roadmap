// Entry point. NOT pure: this is the only file (so far) that touches the page.
// Draws the board, switches views, handles drag/resize with undo/redo (M4) and opens the dialogs (M5, dialogs.js).
// Loading and auto-saving (M6, persist.js decides, storage.js moves the text).
// APP_VERSION is defined by scripts/build.js.

(function start() {
  var VIEWS = ['single', '3pi', 'product'];

  // ---------- start-up: what to show (persist.js decides; see implementation-plan.md "M6 design") ----------
  var store = createStorage();
  // Theme: one choice per browser (THEME_KEY), not part of the roadmap. Until the user picks one, follow the system.
  var systemDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var themeChosen = findTheme(store.get(THEME_KEY)) !== null;
  var themeId = resolveTheme(store.get(THEME_KEY), !!(systemDark && systemDark.matches));
  var themeShown = themeId;   // differs from themeId only while printing
  // Pinned rows: which of Milestones and Epics the person wants kept in view. One choice per browser (PINS_KEY), like the theme.
  var pinWant = readPins(store.get(PINS_KEY));
  // User settings (M9): gap between feature lanes, pinned rows limit, length of a new feature. One object per browser
  // (SETTINGS_KEY), never part of the roadmap; each value is checked on its own (readSettings).
  var settings = readSettings(store.get(SETTINGS_KEY));
  var pinsNow = null;         // what fitPins() decided for the last draw
  var stackNow = null;        // the row heights of the last draw (model.stack), for the window resize check
  document.documentElement.setAttribute('data-theme', themeShown);
  var builtInEl = document.getElementById('embedded-data');
  var keys = storageKeys(builtInEl ? builtInEl.getAttribute('data-file-id') : '');
  var builtIn = readBuiltIn(builtInEl ? builtInEl.textContent : '');
  var start = chooseStart(store.get(keys.data), builtIn, store.ok);
  // The page's own text, taken before anything is drawn, is what Save as HTML copies.
  var pageText = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
  var views = readViewSettings(store.get(keys.view));
  var notes = start.notes.slice();     // banner messages still on screen
  var saveOn = store.ok;               // false once saving is unsafe or impossible; the page keeps working
  // Unreadable saved data is set aside BEFORE anything can overwrite it. If that fails, nothing is saved.
  if (start.brokenText !== null && saveOn && !store.set(keys.broken, start.brokenText)) saveOn = false;
  if (!saveOn && !hasNote('storage-off')) notes.unshift({ code: 'storage-off', detail: '' });

  var state = {
    data: start.data,
    preview: null,          // the roadmap as it would be if the current drag were dropped now
    history: emptyHistory(),
    selection: null,        // { kind, id } of the clicked item, whose linked items are highlighted
    view: views.view,
    startIndex: views.startIndex,
    productCount: views.productCount,
    range: null             // the dates the board currently shows (set by draw)
  };
  var drag = null;          // the drag in progress, see the pointerdown handler
  var noticeTimer = null;

  function byId(id) { return document.getElementById(id); }
  var board = byId('board');
  var tip = byId('tip');
  var hover = null;         // 'kind:id' of the item the tooltip is for
  // The need-by connector is an SVG laid over the board. The board's HTML is rewritten on every draw, so the
  // overlay is created once here and put back after each draw.
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var overlay = document.createElementNS(SVG_NS, 'svg');
  overlay.setAttribute('class', 'overlay');
  overlay.setAttribute('aria-hidden', 'true');

  // Makes next the roadmap as one undo step, keeping the highlight pointed at a renamed item and dropping it for
  // a deleted one. Used by the dialogs.
  function commit(next, info) {
    info = info || {};
    state.history = recordStep(state.history, state.data);
    state.data = next;
    var sel = state.selection;
    if (sel && info.renamed && sel.kind === info.renamed.kind && sel.id === info.renamed.from) state.selection = { kind: sel.kind, id: info.renamed.to };
    if (sel && info.deleted && sel.kind === info.deleted.kind && sel.id === info.deleted.id) state.selection = null;
    if (info.replaced) { state.selection = null; state.startIndex = 0; } // a different roadmap: nothing carries over
    hideNotice();
    draw();
    if (info.deleted) focusAfterDelete(info.deleted.kind);
    changed();
  }

  // A deleted item's element is gone, so the keyboard focus would fall back to the top of the page and the next
  // Tab would start from the beginning. Put it on the "+ Add" button for that kind of item instead: it is in the
  // same row, close to where the item was. (After a mouse click the browser shows no focus ring, so nothing changes.)
  function focusAfterDelete(kind) {
    var which = kind === 'feature' ? 'F' : kind; // 'epic', 'F' or 'milestone': the values of data-add
    var button = board.querySelector('[data-add="' + which + '"]');
    if (button) button.focus({ preventScroll: true });
  }

  // ---------- auto-save and the banner ----------

  var saveTimer = null;
  var dirty = false;
  var SAVE_DELAY_MS = 300;

  function hasNote(code) { return notes.some(function (n) { return n.code === code; }); }
  function dropNote(code) { notes = notes.filter(function (n) { return n.code !== code; }); }
  function drawBanner() {
    var html = bannerHtml(notes);
    var el = byId('banner');
    el.innerHTML = html;
    el.hidden = !html;
  }
  function addNote(note) {
    if (hasNote(note.code)) return;
    notes.push(note);
    drawBanner();
  }

  // Writes the roadmap now, if there is something unsaved. A failed write stops saving and says so once.
  function flush() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!dirty || !saveOn) return;
    dirty = false;
    var text;
    try { text = storageText(state.data); } catch (e) { return; } // never write invalid data
    if (!store.set(keys.data, text)) {
      saveOn = false;
      addNote({ code: 'storage-off', detail: '' });
    }
  }
  // Call after every accepted change to the roadmap (edit, drag, nudge, undo, redo, import).
  function changed() {
    if (hasNote('sample')) { dropNote('sample'); drawBanner(); } // it is no longer the sample once edited
    if (!saveOn) return;
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, SAVE_DELAY_MS);
  }
  function saveView() {
    if (saveOn) store.set(keys.view, viewSettingsText({ view: state.view, startIndex: state.startIndex, productCount: state.productCount }));
  }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  // Another tab saved this roadmap: stop saving here so neither tab silently overwrites the other.
  window.addEventListener('storage', function (event) {
    if (event.key !== keys.data || !saveOn) return;
    saveOn = false;
    dirty = false;
    clearTimeout(saveTimer);
    addNote({ code: 'other-tab', detail: '' });
  });

  byId('banner').addEventListener('click', function (event) {
    var act = event.target.getAttribute && event.target.getAttribute('data-act');
    if (!act) return;
    if (act === 'dismiss') { dropNote(event.target.getAttribute('data-code')); drawBanner(); }
    else if (act === 'reload') { location.reload(); }
    else if (act === 'download-broken') { downloadBroken(); }
    else if (act === 'new-empty') { newEmpty(); }
  });

  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function downloadText(text, name, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function downloadBroken() {
    var text = store.get(keys.broken);
    if (text === null) text = start.brokenText;
    if (text === null) { showNotice('The unreadable copy is no longer available.'); return; }
    downloadText(text, 'safe-roadmap-unreadable-' + todayIso() + '.txt', 'text/plain');
  }
  // Starts again with a blank roadmap, after asking. One undo step.
  function newEmpty() {
    dialogs.askConfirm({
      question: 'Start a new empty roadmap?',
      lines: ['This replaces the roadmap on screen. Undo brings it back until you reload or close the page.', 'Use Export first if you want a copy.']
    }, 'Start empty', true, function () { commit(emptyRoadmap(todayIso()), { replaced: true }); });
  }

  // Goes back to the roadmap built into this file (only offered when there is one), after asking.
  function resetToBuiltIn() {
    if (!(builtIn.present && builtIn.ok)) return;
    dialogs.askConfirm({
      question: 'Reset to the roadmap built into this file?',
      lines: ['Your changes in this browser are replaced. Undo brings them back until you reload or close the page.']
    }, 'Reset', true, function () {
      if (saveOn) store.remove(keys.data);
      commit(builtIn.data, { replaced: true });
    });
  }

  // Downloads a copy of this page with the current roadmap built in, under a new file ID of its own.
  function saveAsHtml() {
    try {
      var ints = new Uint32Array(6);
      window.crypto.getRandomValues(ints);
      var page = pageWithData(pageText, state.data, makeFileId(Array.prototype.slice.call(ints)));
      downloadText(page, htmlFileName(state.data.title, todayIso()), 'text/html');
    } catch (e) {
      showNotice('The page could not be saved as HTML.');
    }
  }

  // ---------- title ----------

  var titleBtn = byId('roadmap-title');
  var titleInput = byId('title-input');
  var editingTitle = false;
  function openTitle() {
    if (editingTitle || drag || dialogs.isOpen()) return;
    editingTitle = true;
    titleInput.value = state.data.title;
    titleBtn.hidden = true;
    titleInput.hidden = false;
    titleInput.focus();
    titleInput.select();
  }
  // keep: true applies the typed title (a blank or unchanged one is ignored); false puts the old one back.
  function closeTitle(keep) {
    if (!editingTitle) return;
    editingTitle = false;
    var typed = titleInput.value;
    titleInput.hidden = true;
    titleBtn.hidden = false;
    var r = keep ? setTitle(state.data, typed) : null;
    if (r && r.ok && r.data.title !== state.data.title) commit(r.data);
    else if (r && !r.ok) showNotice(r.errors[0]);
    titleBtn.focus();
  }
  titleBtn.addEventListener('click', openTitle);
  titleInput.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') { event.preventDefault(); closeTitle(true); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeTitle(false); }
  });
  titleInput.addEventListener('blur', function () { closeTitle(true); });

  var dialogs = createDialogs({
    data: function () { return state.data; },
    view: function () { return state.view; },
    commit: commit,
    focusItem: function (kind, id) { focusItem(kind, id); },
    settings: function () { return settings; },
    themeId: function () { return themeId; },
    setSetting: setSetting,
    setTheme: chooseTheme,
    restoreSettings: restoreSettings
  });

  // Opens the dialog for a new item: 'epic', 'F', 'T' or 'milestone'. It starts in the first PI on screen; a
  // feature or enabler supports the highlighted epic, if one is highlighted. Nothing is added until it is saved.
  function addNew(which) {
    var kind = which === 'F' || which === 'T' ? 'feature' : which;
    var epicId = state.selection && state.selection.kind === 'epic' ? state.selection.id : null;
    dialogs.openItem(kind, newItem(state.data, kind, { type: which, pi: state.startIndex, epicId: epicId, length: settings.newFeatureLength }), true);
  }

  function editItem(kind, id) {
    hideTip();
    clearOverlay();
    dialogs.openItem(kind, findItem(state.data, kind, id), false);
  }

  // What is on screen: the drag preview while dragging, otherwise the saved data.
  function shown() { return state.preview || state.data; }

  // Keeps what the user chose valid for the current data (the number of PIs can change later).
  function clampState() {
    var range = viewRange(state.data.pis, state.view, state.startIndex, state.productCount);
    state.startIndex = range.startIndex;
  }

  // Feature and enabler names wrap, so a bar is as tall as its text needs. The browser is the only thing that
  // knows how tall that is, so after drawing we measure every bar and let fitFeatureLanes() (pure, tested)
  // decide where each lane goes: a taller bar pushes the lanes below it down instead of overlapping them.
  function fitFeatureBars() {
    var track = board.querySelector('.feat-track');
    if (!track) return;
    var bars = Array.prototype.slice.call(track.querySelectorAll('.bar.feat'));
    var markers = Array.prototype.slice.call(track.querySelectorAll('.nb'));
    if (!bars.length) return;

    // 1. a bar too narrow for its name shows only its ID badge (decided from its width, which does not depend on
    //    its text, so this cannot flip back and forth); then let every bar take the height its content needs
    //    Read every width first, then write: reading a width after writing to the previous bar makes the browser
    //    lay the page out again for each bar (hundreds of times with a large roadmap, which made drags stutter).
    //    A bar's width is set in percent of its track, so the writes below cannot change it.
    var widths = bars.map(function (bar) { return bar.getBoundingClientRect().width; });
    bars.forEach(function (bar, i) {
      bar.classList.toggle('compact', !featureShowsText(widths[i]));
      bar.style.height = 'auto';
    });
    // 2. measure (all reads first, then all writes, so the browser lays out the page only once)
    var measured = bars.map(function (bar) {
      return { lane: parseInt(bar.getAttribute('data-lane'), 10) || 0, height: bar.getBoundingClientRect().height };
    });
    var fit = fitFeatureLanes(measured, settings.featureGap);
    // 3. place everything
    bars.forEach(function (bar, i) { bar.style.top = fit.barTops[i] + 'px'; });
    markers.forEach(function (marker) {
      var lane = fit.lanes[parseInt(marker.getAttribute('data-lane'), 10) || 0];
      if (lane) marker.style.top = lane.marker + 'px';
    });
    track.parentNode.style.height = fit.rowHeight + 'px';
  }

  // The element drawn for an item. Compared attribute by attribute, so an ID never has to be put in a selector.
  function itemElement(kind, id) {
    var all = board.querySelectorAll('[data-kind][data-id]');
    for (var i = 0; i < all.length; i++) {
      if (all[i].getAttribute('data-kind') === kind && all[i].getAttribute('data-id') === id) return all[i];
    }
    return null;
  }

  // Once the lowest pinned group has reached the place it sticks at (its own top), the pinned rows are stuck to the
  // window: the class gives that group a stronger bottom edge (styles.css). Asking about the board's top instead
  // would mark a pinned Epics row as stuck while it is still scrolling up towards the PI row.
  function updateStuck() {
    var last = board.querySelector('.stick.last');
    board.classList.toggle('stuck', !!last && last.getBoundingClientRect().top <= (parseFloat(last.style.top) || 0) + 0.5);
  }
  // While the page scrolls, a pinned row stays put and the rest of the board moves, so a connector drawn before the
  // scroll would no longer meet both of its ends: it is drawn again, at most once per frame.
  var scrollFrame = 0;
  window.addEventListener('scroll', function () {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(function () {
      scrollFrame = 0;
      updateStuck();
      if (connectorFor && !drag) showConnectors(connectorFor.kind, connectorFor.id);
    });
  }, { passive: true });

  function draw() {
    clampState();
    var data = shown();
    var model = buildBoard(data, state.view, state.startIndex, state.productCount, themeShown, settings.featureGap);
    state.range = model.range;

    document.title = data.title;
    byId('roadmap-title').textContent = data.title;
    byId('reset-btn').hidden = !(builtIn.present && builtIn.ok);
    // While a drag is in progress only the dragged bar can change: the legend and the pickers are left alone
    // (the redraw when the pointer is released, after `drag` is cleared, rebuilds everything).
    var dragInProgress = !!(drag && drag.moved);
    stackNow = model.stack;
    // during a drag the pinned rows stay as they were when it began (fitPins hold), so none pins or unpins mid-gesture
    pinsNow = fitPins(pinWant, model.stack, window.innerHeight, dragInProgress ? pinsNow : null, settings.pinnedMaxPercent / 100);
    document.documentElement.style.setProperty('--stick-h', pinsNow.height + 'px');
    board.innerHTML = boardHtml(model, pinsNow);
    updateStuck();
    if (!dragInProgress) byId('legend').innerHTML = legendHtml(model);
    fitFeatureBars();
    board.appendChild(overlay);
    clearOverlay();
    hideTip();
    applySelection();
    if (drag && drag.moved) {
      var el = itemElement(drag.kind, drag.id);
      if (el) el.classList.add('dragging');
    }

    Array.prototype.forEach.call(byId('tabs').children, function (button) {
      var on = button.getAttribute('data-view') === state.view;
      button.classList.toggle('on', on);
      button.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    if (!dragInProgress) {
      var c = model.controls;
      byId('start-pi').innerHTML = optionsHtml(c.startPicker);
      byId('start-wrap').hidden = !c.startPicker.visible;
      byId('pi-count').innerHTML = optionsHtml(c.countPicker);
      byId('count-wrap').hidden = !c.countPicker.visible;
    }
    byId('undo').disabled = !canUndo(state.history);
    byId('redo').disabled = !canRedo(state.history);
  }


  // ---------- selection highlight ----------

  // Dims everything except the selected item and the items linked to it (selectionKeys decides which).
  function applySelection() {
    var keys = selectionKeys(shown(), state.selection);
    var all = board.querySelectorAll('[data-kind][data-id]');
    for (var i = 0; i < all.length; i++) {
      var on = keys.indexOf(all[i].getAttribute('data-kind') + ':' + all[i].getAttribute('data-id')) !== -1;
      all[i].classList.toggle('hl', keys.length > 0 && on);
      all[i].classList.toggle('dim', keys.length > 0 && !on);
    }
  }

  function toggleSelection(kind, id) {
    var same = state.selection && state.selection.kind === kind && state.selection.id === id;
    state.selection = same ? null : { kind: kind, id: id };
    applySelection();
  }

  // ---------- hover tooltip and need-by connector ----------

  function hideTip() { tip.hidden = true; hover = null; }

  // tooltipHtml escapes all user text, so its result can be written as HTML.
  function showTip(kind, id, x, y) {
    var key = kind + ':' + id;
    if (hover !== key) {
      var html = tooltipHtml(shown(), state.view, kind, id);
      if (!html) { hideTip(); return; }
      tip.innerHTML = html;
      hover = key;
    }
    tip.hidden = false;
    var w = tip.offsetWidth;
    var h = tip.offsetHeight;
    var left = x + 14 + w > window.innerWidth - 8 ? x - w - 14 : x + 14;
    var top = y + 14 + h > window.innerHeight - 8 ? y - h - 14 : y + 14;
    tip.style.left = Math.max(4, left) + 'px';
    tip.style.top = Math.max(4, top) + 'px';
  }

  // the item whose connectors are drawn ({ kind, id }), so a scroll can draw them again; null when none are
  var connectorFor = null;
  function clearOverlay() {
    while (overlay.firstChild) overlay.removeChild(overlay.firstChild);
    connectorFor = null;
  }

  function needByElement(id) {
    var all = board.querySelectorAll('[data-nb]');
    for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-nb') === id) return all[i];
    return null;
  }

  // A curved dashed line from a feature's need-by marker to its milestone, red when the feature finishes late.
  // Only numbers measured from the page go into the SVG, never user text.
  function showConnectors(kind, id) {
    clearOverlay();
    connectorFor = { kind: kind, id: id };
    var area = board.getBoundingClientRect();
    var originX = area.left + board.clientLeft; // the overlay is placed inside the board's border
    var originY = area.top + board.clientTop;
    connectorPairs(shown(), kind, id).forEach(function (pair) {
      var marker = needByElement(pair.featureId);
      var ms = itemElement('milestone', pair.milestoneId);
      var diamond = ms && ms.querySelector('b.d');
      if (!marker || !diamond) return; // one end is outside the visible range
      var a = marker.getBoundingClientRect();
      var m = diamond.getBoundingClientRect();
      var x1 = a.left + a.width / 2 - originX;
      var y1 = a.top - originY;
      var x2 = m.left + m.width / 2 - originX;
      var y2 = m.bottom - originY;
      var mid = (y1 + y2) / 2;
      var path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', 'M' + x1 + ',' + y1 + ' C' + x1 + ',' + mid + ' ' + x2 + ',' + mid + ' ' + x2 + ',' + y2);
      path.setAttribute('class', 'connector' + (pair.late ? ' late' : ''));
      overlay.appendChild(path);
    });
  }

  board.addEventListener('mousemove', function (event) {
    if (drag) return;
    var el = event.target.closest && event.target.closest('[data-kind][data-id]');
    if (!el || !board.contains(el)) { hideTip(); clearOverlay(); return; }
    var kind = el.getAttribute('data-kind');
    var id = el.getAttribute('data-id');
    if (hover !== kind + ':' + id) showConnectors(kind, id);
    showTip(kind, id, event.clientX, event.clientY);
  });
  board.addEventListener('mouseleave', function () { hideTip(); clearOverlay(); });

  // The same details for keyboard users: focusing an item shows its tooltip and connector.
  board.addEventListener('focusin', function (event) {
    var el = event.target.closest && event.target.closest('[data-kind][data-id]');
    if (!el || drag || quietFocus) return;
    var kind = el.getAttribute('data-kind');
    var id = el.getAttribute('data-id');
    var r = el.getBoundingClientRect();
    showConnectors(kind, id);
    showTip(kind, id, r.left, r.bottom);
  });
  board.addEventListener('focusout', function () { hideTip(); clearOverlay(); });

  // ---------- keyboard: arrow keys nudge, Escape clears the highlight ----------

  // Puts the keyboard focus back on an item after a redraw. By default quietly: after a mouse click or drop the
  // pointer's own tooltip is enough. After an arrow-key move (showDetails) the item's new dates are shown.
  var quietFocus = false;
  function focusItem(kind, id, showDetails) {
    var el = itemElement(kind, id);
    if (!el) return;
    quietFocus = !showDetails;
    el.focus({ preventScroll: true });
    quietFocus = false;
  }

  board.addEventListener('keydown', function (event) {
    if (drag || event.ctrlKey || event.metaKey || event.altKey) return;
    var el = event.target.closest && event.target.closest('[data-kind][data-id]');
    if (!el || !board.contains(el)) return;
    var kind = el.getAttribute('data-kind');
    var id = el.getAttribute('data-id');
    if (event.key === 'Enter') { event.preventDefault(); editItem(kind, id); return; }
    if (event.key === ' ') { event.preventDefault(); toggleSelection(kind, id); return; } // highlight, like a click
    if (event.key === 'Delete') { event.preventDefault(); hideTip(); dialogs.askDelete(kind, id); return; }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    var delta = nudgeDelta(state.data, kind, id, state.view, event.key === 'ArrowLeft' ? -1 : 1, event.shiftKey);
    if (!delta) return;
    var r = dragPreview(state.data, kind, id, state.view, 'move', delta);
    if (!r.ok || !r.changed) return;
    state.history = recordStep(state.history, state.data);
    state.data = r.data;
    draw();
    changed();
    showNotice(r.notice);
    focusItem(kind, id, true);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape' || isTyping(event.target) || dialogs.isOpen()) return;
    state.selection = null;
    applySelection();
  });

  // ---------- notices ("Shortened to fit PI 09") ----------

  function showNotice(text) {
    var el = byId('notice');
    clearTimeout(noticeTimer);
    el.textContent = text;
    el.hidden = !text;
    if (text) noticeTimer = setTimeout(hideNotice, 8000);
  }
  function hideNotice() { showNotice(''); }

  // ---------- drag and resize ----------
  // The pointer is captured by the board itself, not by the bar: the board is redrawn on every step of a drag,
  // which replaces the bar, but the board element stays, so the drag keeps working over the toolbar and outside
  // the window. Every step is computed from the dates the item had when the drag began (dragPreview), and only
  // the drop changes the data, as one undo step.

  board.addEventListener('pointerdown', function (event) {
    if (event.button !== 0 || drag || !event.target.closest) return;
    var el = event.target.closest('[data-kind][data-id]');
    if (!el || !board.contains(el)) return;
    var kind = el.getAttribute('data-kind');
    var id = el.getAttribute('data-id');
    var cls = event.target.classList;
    var mode = cls.contains('hs') ? 'resize-start' : cls.contains('he') ? 'resize-end' : 'move';
    var item = findItem(state.data, kind, id);
    var track = el.closest('.track');
    if (!item || !track || !allowedDragMode(kind, mode) || !state.range) return;
    drag = {
      kind: kind, id: id, mode: mode, pointerId: event.pointerId,
      x: event.clientX,
      trackWidth: track.getBoundingClientRect().width,
      span: dayNumber(state.range.end) - dayNumber(state.range.start) + 1,
      original: datesOf(kind, item),
      moved: false, delta: null, result: null
    };
    board.setPointerCapture(event.pointerId);
    event.preventDefault(); // no text selection or native image drag
  });

  board.addEventListener('pointermove', function (event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    var dx = event.clientX - drag.x;
    if (!drag.moved) {
      if (!isDragDistance(dx)) return;
      drag.moved = true;
      hideNotice();
      board.classList.add('dragging');
      board.classList.toggle('resizing', drag.mode !== 'move');
    }
    var delta = pixelsToDays(dx, drag.trackWidth, drag.span);
    if (delta === drag.delta) return; // same day as last time: nothing to redraw
    drag.delta = delta;
    var r = dragPreview(state.data, drag.kind, drag.id, state.view, drag.mode, delta, drag.original);
    if (!r.ok) return;
    drag.result = r;
    state.preview = r.data;
    draw();
  });

  function endDrag(event, keep) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    var d = drag;
    drag = null;
    board.classList.remove('dragging', 'resizing');
    if (board.hasPointerCapture && board.hasPointerCapture(d.pointerId)) board.releasePointerCapture(d.pointerId);
    if (!d.moved) { // a click, not a drag: select (or deselect) the item and focus it so the arrow keys work
      if (keep) { toggleSelection(d.kind, d.id); focusItem(d.kind, d.id); }
      return;
    }
    state.preview = null;
    if (keep && d.result && d.result.changed) {
      state.history = recordStep(state.history, state.data);
      state.data = d.result.data;
    }
    draw();
    if (keep && d.result && d.result.changed) changed();
    if (keep && d.result && d.result.changed) showNotice(d.result.notice);
    focusItem(d.kind, d.id);
  }
  board.addEventListener('pointerup', function (event) { endDrag(event, true); });
  // the system took the pointer away (for example a touch turned into a scroll): drop nothing
  board.addEventListener('pointercancel', function (event) { endDrag(event, false); });
  board.addEventListener('lostpointercapture', function (event) { endDrag(event, false); });

  // ---------- double-click to edit, "+ Epic" buttons to add ----------

  board.addEventListener('dblclick', function (event) {
    // The board captures the pointer on pointerdown, so some browsers send the double-click to the board
    // itself rather than to the bar: find the item under the pointer instead of trusting event.target.
    var under = document.elementFromPoint(event.clientX, event.clientY) || event.target;
    var el = under.closest && under.closest('[data-kind][data-id]');
    if (!el || !board.contains(el) || drag) return;
    var kind = el.getAttribute('data-kind');
    var id = el.getAttribute('data-id');
    state.selection = { kind: kind, id: id }; // the two clicks before it toggled the highlight on and off
    applySelection();
    editItem(kind, id);
  });
  board.addEventListener('click', function (event) {
    var button = event.target.closest && event.target.closest('[data-add]');
    if (button && board.contains(button)) { addNew(button.getAttribute('data-add')); return; }
    var pin = event.target.closest && event.target.closest('[data-pin]');
    if (pin && board.contains(pin) && !drag) togglePin(pin.getAttribute('data-pin'));
  });

  // Pin or unpin the Milestones or Epics row. The board is redrawn, so the keyboard focus goes back to the same button.
  function togglePin(which) {
    if (which !== 'milestones' && which !== 'epics') return;
    pinWant[which] = !pinWant[which];
    store.set(PINS_KEY, pinsText(pinWant));   // if storage is blocked the choice still applies for this visit
    draw();
    var again = board.querySelector('[data-pin="' + which + '"]');
    if (again) again.focus({ preventScroll: true });
  }

  // ---------- undo / redo ----------

  // Runs fn (which redraws the board), then puts the keyboard focus back on the same item or "+ Add" button. Drawing
  // replaces every element, so without this the focus would drop to the top of the page after Ctrl+Z or Ctrl+Y and
  // the next Tab would start from the beginning. Undo of a delete may bring the item back; the focus stays put.
  function keepFocus(fn) {
    var a = document.activeElement;
    var inBoard = !!a && a !== document.body && board.contains(a);
    var kind = inBoard ? a.getAttribute('data-kind') : null;
    var id = inBoard ? a.getAttribute('data-id') : null;
    var add = inBoard ? a.getAttribute('data-add') : null;
    var pin = inBoard ? a.getAttribute('data-pin') : null;
    fn();
    if (kind && id) focusItem(kind, id);
    else if (add) {
      var button = board.querySelector('[data-add="' + add + '"]');
      if (button) button.focus({ preventScroll: true });
    } else if (pin) {
      var pinButton = board.querySelector('[data-pin="' + pin + '"]');
      if (pinButton) pinButton.focus({ preventScroll: true });
    }
  }

  function undo() {
    if (drag) return;
    var u = undoStep(state.history, state.data);
    if (!u) return;
    state.history = u.history;
    state.data = u.data;
    hideNotice();
    keepFocus(draw);
    changed();
  }
  function redo() {
    if (drag) return;
    var r = redoStep(state.history, state.data);
    if (!r) return;
    state.history = r.history;
    state.data = r.data;
    hideNotice();
    keepFocus(draw);
    changed();
  }

  function isTyping(target) {
    var tag = target && target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!(target && target.isContentEditable);
  }
  document.addEventListener('keydown', function (event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || isTyping(event.target) || dialogs.isOpen()) return;
    var key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) { event.preventDefault(); undo(); }
    else if (key === 'y' || (key === 'z' && event.shiftKey)) { event.preventDefault(); redo(); }
  });
  byId('undo').addEventListener('click', undo);
  byId('redo').addEventListener('click', redo);
  byId('save-html-btn').addEventListener('click', saveAsHtml);
  byId('new-btn').addEventListener('click', function () { hideTip(); clearOverlay(); newEmpty(); });
  byId('reset-btn').addEventListener('click', function () { hideTip(); clearOverlay(); resetToBuiltIn(); });
  byId('funding-btn').addEventListener('click', function () { hideTip(); clearOverlay(); dialogs.openFunding(); });
  byId('pi-btn').addEventListener('click', function () { hideTip(); clearOverlay(); dialogs.openPis(); });
  byId('import-btn').addEventListener('click', function () { hideTip(); clearOverlay(); dialogs.startImport(); });
  byId('export-btn').addEventListener('click', function () {
    if (!dialogs.exportRoadmap(todayIso())) showNotice('The roadmap could not be exported.');
  });

  // ---------- views ----------

  byId('tabs').addEventListener('click', function (event) {
    var view = event.target.getAttribute && event.target.getAttribute('data-view');
    if (VIEWS.indexOf(view) !== -1) {
      state.view = view;
      draw();
      saveView();
    }
  });
  byId('start-pi').addEventListener('change', function (event) {
    state.startIndex = parseInt(event.target.value, 10) || 0;
    draw();
    saveView();
  });
  byId('pi-count').addEventListener('change', function (event) {
    state.productCount = parseInt(event.target.value, 10) || 6;
    draw();
    saveView();
  });

  // ---------- settings and theme (M9: both in the Settings dialog, opened by the gear) ----------

  var settingsButton = byId('settings-btn');
  settingsButton.innerHTML = ICON_GEAR;   // static markup, no roadmap text
  settingsButton.addEventListener('click', function () { hideTip(); clearOverlay(); dialogs.openSettings(); });

  // Changes one setting at once. A value that readSettings would not accept is ignored. The board is drawn again
  // for the gap and the pinned rows limit; the length of a new item only matters when the next one is added.
  function setSetting(key, value) {
    var next = { featureGap: settings.featureGap, pinnedMaxPercent: settings.pinnedMaxPercent, newFeatureLength: settings.newFeatureLength };
    next[key] = value;
    next = readSettings(settingsText(next));
    if (sameSettings(next, settings)) return;
    settings = next;
    store.set(SETTINGS_KEY, settingsText(settings));   // if storage is blocked the setting still applies for this visit
    if (key !== 'newFeatureLength') draw();
  }

  // Restore defaults: every setting back to its default and the theme back to following the system, live, as it is
  // before a theme is first chosen. Both keys are removed, so nothing of the old choice is left behind.
  function restoreSettings() {
    settings = defaultSettings();
    store.remove(SETTINGS_KEY);
    store.remove(THEME_KEY);
    themeChosen = false;
    themeId = resolveTheme(null, !!(systemDark && systemDark.matches));
    showTheme(themeId);
  }

  // Shows a theme: the colour variables switch at once; the bars are drawn again because funding colours are tinted.
  function showTheme(id) {
    themeShown = id;
    document.documentElement.setAttribute('data-theme', id);
    hideTip();
    draw();
  }
  // The Theme list in the Settings dialog.
  function chooseTheme(id) {
    if (!findTheme(id)) return;
    themeId = id;
    themeChosen = true;
    store.set(THEME_KEY, themeId);   // if storage is blocked the theme still applies for this visit
    showTheme(themeId);
  }
  // Until a theme is chosen, a change of the system setting (for example at sunset) is followed live.
  if (systemDark && systemDark.addEventListener) {
    systemDark.addEventListener('change', function () {
      if (themeChosen) return;
      themeId = resolveTheme(null, systemDark.matches);
      showTheme(themeId);
      dialogs.syncSettings();
    });
  }
  // Paper is always printed with the Light theme, whatever is on screen.
  window.addEventListener('beforeprint', function () { if (themeShown !== DEFAULT_LIGHT_THEME) showTheme(DEFAULT_LIGHT_THEME); });
  window.addEventListener('afterprint', function () { if (themeShown !== themeId) showTheme(themeId); });

  // A narrower or wider window changes how names wrap, so the bars are measured again. Waiting for a pause in
  // resizing keeps this cheap; only the feature row is touched, so nothing else flickers.
  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      // a taller or shorter window can change which pinned rows fit (fitPins); then everything is drawn again
      var now = stackNow ? fitPins(pinWant, stackNow, window.innerHeight, null, settings.pinnedMaxPercent / 100) : null;
      if (now && pinsNow && !drag && (now.milestones !== pinsNow.milestones || now.epics !== pinsNow.epics)) draw();
      else fitFeatureBars();
    }, 60);
  });
  // The page's fonts can arrive after the first draw and change the text width, so fit once more when ready.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitFeatureBars);

  draw();
  drawBanner();
})();
