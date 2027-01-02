// Dialogs on the page (M5). NOT pure: uses <dialog> elements. The form HTML and every rule come from pure
// modules (forms.js, ops.js, rules.js); this file only shows the dialogs, reads the fields and hands edits back.
//
// createDialogs(app) is called once by main.js, with:
//   app.data()                 the current roadmap
//   app.view()                 'single' | '3pi' | 'product'
//   app.commit(next, info)     makes next the roadmap as one undo step; info: { renamed:{kind,from,to} } or
//                              { deleted:{kind,id} } so main.js can keep the selection right
//   app.focusItem(kind, id)    puts the keyboard focus back on an item after the dialog closes
//   app.settings()             the user settings (settings.js), and app.themeId() the theme on screen
//   app.setSetting(key, value) changes one setting at once; app.setTheme(id) chooses a theme
//   app.restoreSettings()      puts every setting and the theme back to the defaults

function createDialogs(app) {
  function byId(id) { return document.getElementById(id); }
  var itemDialog = byId('item-dialog');
  var itemForm = byId('item-form');
  var confirmDialog = byId('confirm-dialog');
  var current = null; // the item dialog's state: { kind, item, isNew, idTouched, fundingTouched }
  var onConfirm = null;
  var returnFocus = null;

  function field(id) { return itemForm.querySelector('#' + id); }
  function value(id) { var el = field(id); return el ? el.value : undefined; }

  function showErrors(list) {
    var ul = field('f-errs');
    ul.textContent = '';
    list.slice(0, DIALOG_MAX_ERRORS).forEach(function (text) {
      var li = document.createElement('li');
      li.textContent = text;
      ul.appendChild(li);
    });
  }

  function exceptSelf() { return current.isNew ? null : { kind: current.kind, id: current.item.id }; }

  function checkId() {
    var input = field('f-id');
    var problem = idProblem(app.data(), input.value.trim(), exceptSelf());
    field('f-id-msg').textContent = problem;
    input.setAttribute('aria-invalid', problem ? 'true' : 'false');
  }

  function updateIpWarning() {
    var warn = field('f-ipw');
    if (!warn) return;
    var s = value('f-start');
    var e = value('f-end');
    warn.hidden = !(isRoadmapDate(s) && isRoadmapDate(e) && s <= e && overlapsIpSprint(app.data().pis, { start: s, end: e }));
  }

  function readValues() {
    var v = {
      id: value('f-id'), jiraKey: value('f-jira'), name: value('f-name'), description: value('f-desc'),
      status: value('f-status'), fundingSourceId: value('f-fs'),
      kind: value('f-mkind'), date: value('f-date'),
      startPi: value('f-start-pi'), endPi: value('f-end-pi'),
      start: value('f-start'), end: value('f-end'), type: value('f-type'),
      needBy: value('f-needby'), milestoneId: value('f-ms')
    };
    v.epicIds = Array.prototype.filter.call(itemForm.querySelectorAll('.f-ep'), function (c) { return c.checked; })
      .map(function (c) { return c.value; });
    return v;
  }

  // ---------- item details ----------

  // Opens the dialog for an existing item, or (isNew) for a draft from newItem() that is only added on save.
  function openItem(kind, item, isNew) {
    if (!item || itemDialog.open) return;
    returnFocus = document.activeElement;
    current = { kind: kind, item: item, isNew: !!isNew, idTouched: false, fundingTouched: false };
    itemForm.innerHTML = itemFormHtml(app.data(), kind, item, { isNew: isNew, view: app.view() });
    itemDialog.setAttribute('aria-labelledby', 'f-title');

    field('f-id').addEventListener('input', function () { current.idTouched = true; checkId(); });
    field('f-cancel').addEventListener('click', function () { itemDialog.close(); });
    var del = field('f-delete');
    if (del) del.addEventListener('click', function () { askDelete(kind, item.id); });

    if (kind === 'feature') {
      field('f-type').addEventListener('change', function () {
        var input = field('f-id');
        input.value = idAfterTypeChange(app.data(), input.value, item, field('f-type').value, current.idTouched, exceptSelf());
        checkId();
      });
      ['f-start', 'f-end'].forEach(function (id) { field(id).addEventListener('input', updateIpWarning); });
      // a new feature's funding source follows its first epic, until the user picks one
      if (isNew) {
        field('f-fs').addEventListener('change', function () { current.fundingTouched = true; });
        Array.prototype.forEach.call(itemForm.querySelectorAll('.f-ep'), function (box) {
          box.addEventListener('change', function () {
            if (current.fundingTouched) return;
            var first = itemForm.querySelector('.f-ep:checked');
            var epic = first && findItem(app.data(), 'epic', first.value);
            if (epic) field('f-fs').value = epic.fundingSourceId;
          });
        });
      }
    }

    itemDialog.showModal();
    field('f-name').select();
  }

  function save() {
    var data = app.data();
    var c = current;
    var read = readItemForm(data, c.kind, c.item, readValues(), c.isNew);
    if (read.errors.length) { showErrors(read.errors); return; }
    var r;
    if (c.isNew) {
      var item = JSON.parse(JSON.stringify(c.item));
      Object.keys(read.changes).forEach(function (k) { item[k] = read.changes[k]; });
      r = addItem(data, c.kind, item);
    } else {
      r = updateItem(data, c.kind, c.item.id, read.changes);
    }
    if (!r.ok) { showErrors(r.errors); return; }
    var newId = read.changes.id;
    returnFocus = null;
    itemDialog.close();
    app.commit(r.data, r.idChanged ? { renamed: { kind: c.kind, from: c.item.id, to: newId } } : {});
    app.focusItem(c.kind, newId);
  }

  itemForm.addEventListener('submit', function (event) {
    event.preventDefault(); // the dialog closes only when the edit is accepted
    if (current) save();
  });
  itemDialog.addEventListener('close', function () {
    if (itemDialog.open) return; // a late event from before the dialog was opened again (see the confirm dialog)
    current = null;
    itemForm.innerHTML = '';
    if (returnFocus && returnFocus.focus && document.contains(returnFocus)) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  });

  // ---------- confirm before deleting ----------

  // Asks a question with Cancel (the default) and a confirm button; run() is called only on confirm.
  // text: { question, lines }. okLabel: the confirm button's text. danger: red button for destructive actions.
  function askConfirm(text, okLabel, danger, run) {
    if (confirmDialog.open) return;
    byId('confirm-question').textContent = text.question;
    var ul = byId('confirm-lines');
    ul.textContent = '';
    text.lines.forEach(function (line) {
      var li = document.createElement('li');
      li.textContent = line;
      ul.appendChild(li);
    });
    var ok = byId('confirm-ok');
    ok.textContent = okLabel;
    ok.classList.toggle('danger', !!danger);
    onConfirm = run;
    if (!itemDialog.open) returnFocus = document.activeElement;
    confirmDialog.showModal();
    byId('confirm-cancel').focus(); // the safe choice is the default
  }

  function askDelete(kind, id) {
    var text = deleteConfirmText(app.data(), kind, id);
    if (!text) return;
    askConfirm(text, 'Delete', true, function () {
      var r = deleteItem(app.data(), kind, id);
      if (!r.ok) return;
      if (itemDialog.open) { returnFocus = null; itemDialog.close(); }
      app.commit(r.data, { deleted: { kind: kind, id: id } });
    });
  }

  byId('confirm-cancel').addEventListener('click', function () { confirmDialog.close(); });
  byId('confirm-ok').addEventListener('click', function () {
    var run = onConfirm;
    onConfirm = null;
    confirmDialog.close();
    if (run) run();
  });
  confirmDialog.addEventListener('close', function () {
    // The close event arrives after the dialog has closed; if it was already opened again for another question,
    // this event belongs to the earlier one and must not touch the new state.
    if (confirmDialog.open) return;
    onConfirm = null;
    if (!itemDialog.open && returnFocus && returnFocus.focus && document.contains(returnFocus)) returnFocus.focus({ preventScroll: true });
    if (!itemDialog.open) returnFocus = null;
  });

  // ---------- funding sources ----------

  var fundingDialog = byId('funding-dialog');
  var fundingForm = byId('funding-form');
  var fundingRows = null;       // the list being edited: [{ id, name, colour }]; nothing is saved until Save
  var fundingReturnFocus = null;
  var NEW_COLOURS = ['#16a085', '#c0392b', '#34495e', '#d35400', '#7f8c8d', '#2980b9', '#8e44ad', '#27ae60'];

  function fsEl(id) { return fundingForm.querySelector('#' + id); }

  // Copies what the user has typed back into fundingRows (before the form is redrawn, or saved).
  function syncFundingRows() {
    fundingRows = fundingRows.map(function (r, i) {
      return { id: r.id, name: fsEl('fs-name-' + i).value, colour: fsEl('fs-col-' + i).value };
    });
  }

  function showFundingErrors(list) {
    var ul = fsEl('fs-errs');
    ul.textContent = '';
    list.slice(0, DIALOG_MAX_ERRORS).forEach(function (text) {
      var li = document.createElement('li');
      li.textContent = text;
      ul.appendChild(li);
    });
  }

  function drawFunding(focusId) {
    fundingForm.innerHTML = fundingFormHtml(app.data(), fundingRows);
    fsEl('fs-cancel').addEventListener('click', function () { fundingDialog.close(); });
    fsEl('fs-add').addEventListener('click', function () {
      syncFundingRows();
      var id = nextFundingSourceId({ fundingSources: fundingRows.concat(app.data().fundingSources) });
      fundingRows.push({ id: id, name: '', colour: NEW_COLOURS[fundingRows.length % NEW_COLOURS.length] });
      drawFunding('fs-name-' + (fundingRows.length - 1));
    });
    fundingRows.forEach(function (r, i) {
      fsEl('fs-del-' + i).addEventListener('click', function () {
        syncFundingRows();
        fundingRows.splice(i, 1);
        drawFunding(fundingRows.length ? 'fs-name-' + Math.min(i, fundingRows.length - 1) : 'fs-add');
      });
    });
    if (focusId) fsEl(focusId).focus();
  }

  function sameSources(a, b) {
    return a.length === b.length && a.every(function (f, i) {
      return f.id === b[i].id && f.name === b[i].name && f.colour === b[i].colour;
    });
  }

  function openFunding() {
    if (fundingDialog.open || itemDialog.open || confirmDialog.open) return;
    fundingReturnFocus = document.activeElement;
    fundingRows = app.data().fundingSources.map(function (f) { return { id: f.id, name: f.name, colour: f.colour }; });
    drawFunding(null);
    fundingDialog.showModal();
    fsEl('fs-name-0').focus();
  }

  function saveFunding() {
    syncFundingRows();
    var read = readFundingForm(fundingRows, fundingRows.map(function (r) { return { name: r.name, colour: r.colour }; }));
    if (read.errors.length) { showFundingErrors(read.errors); return; }
    var r = setFundingSources(app.data(), read.value);
    if (!r.ok) { showFundingErrors(r.errors); return; }
    var unchanged = sameSources(app.data().fundingSources, r.data.fundingSources);
    fundingDialog.close();
    if (!unchanged) app.commit(r.data, {}); // one undo step; no step when nothing changed
  }

  fundingForm.addEventListener('submit', function (event) {
    event.preventDefault(); // the dialog closes only when the edit is accepted
    if (fundingRows) saveFunding();
  });
  fundingDialog.addEventListener('close', function () {
    if (fundingDialog.open) return; // a late event from before the dialog was opened again
    fundingRows = null;
    fundingForm.innerHTML = '';
    if (fundingReturnFocus && fundingReturnFocus.focus && document.contains(fundingReturnFocus)) fundingReturnFocus.focus({ preventScroll: true });
    fundingReturnFocus = null;
  });

  // ---------- PI dates ----------

  var piDialog = byId('pi-dialog');
  var piForm = byId('pi-form');
  var piRows = null;        // the list being edited: [{ name, start, end, sprintWeeks }]; nothing is saved until the end
  var piPending = null;     // step two: { pis, change } while the list of moved items is shown
  var piReturnFocus = null;

  function piEl(id) { return piForm.querySelector('#' + id); }

  function showPiErrors(list) {
    var ul = piEl('pi-errs');
    ul.textContent = '';
    list.slice(0, DIALOG_MAX_ERRORS).forEach(function (text) {
      var li = document.createElement('li');
      li.textContent = text;
      ul.appendChild(li);
    });
  }

  function syncPiRows() {
    piRows = piRows.map(function (r, i) {
      return { name: piEl('pi-name-' + i).value, start: piEl('pi-start-' + i).value, end: piEl('pi-end-' + i).value, sprintWeeks: piEl('pi-sw-' + i).value };
    });
  }

  function drawPi(focusId) {
    piPending = null;
    piForm.innerHTML = piFormHtml(piRows);
    piEl('pi-cancel').addEventListener('click', function () { piDialog.close(); });
    piEl('pi-add').addEventListener('click', function () {
      syncPiRows();
      var valid = piRows.filter(function (r) { return isRoadmapDate(r.start) && isRoadmapDate(r.end); });
      piRows.push(proposeNextPi(valid));
      drawPi('pi-name-' + (piRows.length - 1));
    });
    piRows.forEach(function (r, i) {
      piEl('pi-del-' + i).addEventListener('click', function () {
        syncPiRows();
        if (piRows.length < 2) return;
        piRows.splice(i, 1);
        drawPi('pi-name-' + Math.min(i, piRows.length - 1));
      });
    });
    if (focusId) piEl(focusId).focus();
  }

  function openPis() {
    if (piDialog.open || itemDialog.open || confirmDialog.open || fundingDialog.open) return;
    piReturnFocus = document.activeElement;
    piRows = app.data().pis.map(function (p) { return { name: p.name, start: p.start, end: p.end, sprintWeeks: p.sprintWeeks }; });
    drawPi(null);
    piDialog.showModal();
    piEl('pi-name-0').focus();
  }

  function samePis(a, b) {
    return a.length === b.length && a.every(function (p, i) {
      return p.name === b[i].name && p.start === b[i].start && p.end === b[i].end && p.sprintWeeks === b[i].sprintWeeks;
    });
  }

  function commitPis(pis) {
    var r = setPis(app.data(), pis);
    if (!r.ok) return r;
    piDialog.close();
    app.commit(r.data, {});
    return r;
  }

  // Step one: check the rows, then either save at once (nothing moves) or show what would move.
  function savePis() {
    syncPiRows();
    var read = readPiForm(piRows);
    if (read.errors.length) { showPiErrors(read.errors); return; }
    var data = app.data();
    if (samePis(data.pis, read.value)) { piDialog.close(); return; } // nothing changed: no undo step
    var preview = previewPiChange(data, read.value);
    if (!preview.ok) { showPiErrors(preview.errors); return; }
    var change = piChangeLines(data, preview);
    if (!change.count) {
      var done = commitPis(read.value);
      if (!done.ok) showPiErrors(done.errors);
      return;
    }
    piForm.innerHTML = piPreviewHtml(change);
    piPending = { pis: read.value };
    piEl('pi-back').addEventListener('click', function () { drawPi('pi-save'); });
    piEl('pi-confirm').focus();
  }

  // Step two: the user has seen the list and confirmed.
  function confirmPis() {
    var done = commitPis(piPending.pis);
    if (!done.ok) showPiErrors(done.errors); // e.g. a removed PI that still holds a feature: shown, never swallowed
  }

  piForm.addEventListener('submit', function (event) {
    event.preventDefault(); // the dialog closes only when the edit is accepted
    if (!piRows) return;
    if (piPending) confirmPis(); else savePis();
  });
  piDialog.addEventListener('close', function () {
    if (piDialog.open) return; // a late event from before the dialog was opened again
    piRows = null;
    piPending = null;
    piForm.innerHTML = '';
    if (piReturnFocus && piReturnFocus.focus && document.contains(piReturnFocus)) piReturnFocus.focus({ preventScroll: true });
    piReturnFocus = null;
  });

  // ---------- import and export ----------

  var importDialog = byId('import-dialog');
  var importBox = byId('import-box');
  var importFile = byId('import-file');
  var importPending = null; // the parsed roadmap waiting for the user's confirmation
  var importReturnFocus = null;

  function anyOpen() { return itemDialog.open || confirmDialog.open || fundingDialog.open || piDialog.open || importDialog.open || settingsDialog.open; }

  function showImport(result, fileName) {
    importPending = result.ok ? result.data : null;
    importBox.innerHTML = importDialogHtml(result, fileName);
    var close = importBox.querySelector('#imp-close');
    var cancel = importBox.querySelector('#imp-cancel');
    var ok = importBox.querySelector('#imp-ok');
    if (close) close.addEventListener('click', function () { importDialog.close(); });
    if (cancel) cancel.addEventListener('click', function () { importDialog.close(); });
    if (ok) ok.addEventListener('click', function () {
      var next = importPending;
      importDialog.close();
      if (next) app.commit(next, { replaced: true });
    });
    importDialog.showModal();
    (cancel || close).focus(); // the safe choice is the default
  }

  importDialog.addEventListener('close', function () {
    if (importDialog.open) return;
    importPending = null;
    importBox.innerHTML = '';
    if (importReturnFocus && importReturnFocus.focus && document.contains(importReturnFocus)) importReturnFocus.focus({ preventScroll: true });
    importReturnFocus = null;
  });

  // "Import" button: pick a file, read it as text, check it, then ask.
  function startImport() {
    if (anyOpen()) return;
    importReturnFocus = document.activeElement;
    importFile.value = ''; // so choosing the same file twice still fires "change"
    importFile.click();
  }

  importFile.addEventListener('change', function () {
    var file = importFile.files && importFile.files[0];
    importFile.value = ''; // forget the choice at once, so picking the same file again still fires "change"
    if (!file) { importReturnFocus = null; return; }
    if (anyOpen()) return;
    // refuse before reading (the size in bytes is never smaller than the number of characters)
    if (file.size > MAX_IMPORT_CHARS) { showImport({ ok: false, errors: ['The file is too large to be a roadmap export.'] }, file.name); return; }
    var reader = new FileReader();
    reader.onload = function () { showImport(parseRoadmapText(String(reader.result)), file.name); };
    reader.onerror = function () { showImport({ ok: false, errors: ['The file could not be read.'] }, file.name); };
    reader.readAsText(file);
  });

  // "Export" button: downloads the roadmap as JSON. Returns false if the data could not be exported.
  function exportRoadmap(todayIso) {
    var text;
    try { text = exportJson(app.data()); } catch (e) { return false; }
    var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    var link = document.createElement('a');
    link.href = url;
    link.download = exportFileName(app.data().title, todayIso);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return true;
  }

  // ---------- Settings (M9) ----------
  // Drawn once; after that only the values change, so a slider is never rebuilt while it is being dragged.
  // Every change applies at once (main.js saves it and draws again); there is nothing to save or cancel.
  var settingsDialog = byId('settings-dialog');
  var settingsForm = byId('settings-form');
  var settingsReturnFocus = null;
  settingsForm.innerHTML = settingsFormHtml(THEMES, app.themeId(), app.settings());
  function setEl(id) { return settingsForm.querySelector('#' + id); }

  // Puts the current settings and theme into the fields.
  function syncSettings() {
    var s = app.settings();
    setEl('theme-select').value = app.themeId();
    setEl('set-gap').value = String(s.featureGap);
    setEl('set-gap-out').textContent = settingValueText('featureGap', s.featureGap);
    setEl('set-pin').value = String(s.pinnedMaxPercent);
    setEl('set-pin-out').textContent = settingValueText('pinnedMaxPercent', s.pinnedMaxPercent);
    setEl('set-len').value = s.newFeatureLength;
  }

  function openSettings() {
    if (anyOpen()) return;
    settingsReturnFocus = document.activeElement;
    syncSettings();
    settingsDialog.showModal();
    setEl('theme-select').focus();
  }

  setEl('theme-select').addEventListener('change', function () { app.setTheme(setEl('theme-select').value); });
  // "input" fires while a slider moves, so the board follows it; the value shown follows too
  setEl('set-gap').addEventListener('input', function () { app.setSetting('featureGap', parseInt(setEl('set-gap').value, 10)); syncSettings(); });
  setEl('set-pin').addEventListener('input', function () { app.setSetting('pinnedMaxPercent', parseInt(setEl('set-pin').value, 10)); syncSettings(); });
  setEl('set-len').addEventListener('change', function () { app.setSetting('newFeatureLength', setEl('set-len').value); syncSettings(); });
  setEl('set-reset').addEventListener('click', function () { app.restoreSettings(); syncSettings(); });
  settingsDialog.addEventListener('close', function () {
    if (settingsDialog.open) return;
    if (settingsReturnFocus && settingsReturnFocus.focus && document.contains(settingsReturnFocus)) settingsReturnFocus.focus({ preventScroll: true });
    settingsReturnFocus = null;
  });

  return {
    openSettings: openSettings,
    syncSettings: syncSettings,
    openItem: openItem,
    askDelete: askDelete,
    askConfirm: askConfirm,
    openFunding: openFunding,
    openPis: openPis,
    startImport: startImport,
    exportRoadmap: exportRoadmap,
    isOpen: anyOpen
  };
}
