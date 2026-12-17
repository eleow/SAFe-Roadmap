// Undo/redo history. PURE: no DOM, no browser globals. Kept in memory only, so it is lost on reload.
//
// Edits never change their input (ops.js), so a step is simply the roadmap copy from before it. A history is
// { past: [older ... newest], future: [nearest redo ... furthest] } and every function returns a new one.

var HISTORY_LIMIT = 50;

function emptyHistory() {
  return { past: [], future: [] };
}

// Call after a successful edit with the roadmap as it was BEFORE the edit. A new edit clears the redo list.
function recordStep(history, previous) {
  var past = history.past.concat([previous]);
  if (past.length > HISTORY_LIMIT) past = past.slice(past.length - HISTORY_LIMIT);
  return { past: past, future: [] };
}

// Returns { history, data } to show, or null when there is nothing to undo.
function undoStep(history, current) {
  if (!history.past.length) return null;
  return {
    history: { past: history.past.slice(0, -1), future: [current].concat(history.future) },
    data: history.past[history.past.length - 1]
  };
}

// Returns { history, data } to show, or null when there is nothing to redo.
function redoStep(history, current) {
  if (!history.future.length) return null;
  return {
    history: { past: history.past.concat([current]), future: history.future.slice(1) },
    data: history.future[0]
  };
}

function canUndo(history) { return history.past.length > 0; }
function canRedo(history) { return history.future.length > 0; }
