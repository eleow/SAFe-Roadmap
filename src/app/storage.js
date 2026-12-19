// Browser storage, wrapped so that nothing here can throw. NOT pure: it touches window.localStorage.
// Every decision about WHAT to store lives in persist.js; this file only moves strings.
//
//   var store = createStorage();
//   store.ok            false when localStorage is blocked, missing or not writable (private mode, policy)
//   store.get(key)      the stored text, or null when there is none or it cannot be read
//   store.set(key, t)   true if written, false if not (full, blocked)
//   store.remove(key)   true if removed or absent

function createStorage() {
  var area = null;
  try { area = window.localStorage; } catch (e) { area = null; }

  var ok = false;
  if (area) {
    try {
      area.setItem('safeRoadmap.probe', '1');
      area.removeItem('safeRoadmap.probe');
      ok = true;
    } catch (e) { ok = false; }
  }

  return {
    ok: ok,
    get: function (key) {
      if (!area) return null;
      try { return area.getItem(key); } catch (e) { return null; }
    },
    set: function (key, text) {
      if (!area) return false;
      try { area.setItem(key, text); return true; } catch (e) { return false; }
    },
    remove: function (key) {
      if (!area) return false;
      try { area.removeItem(key); return true; } catch (e) { return false; }
    }
  };
}
