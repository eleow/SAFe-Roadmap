// Entry point. NOT pure: this is the only file (so far) that touches the page.
// M3: draws the read-only board and switches views. Dragging, dialogs and saving come in M4 to M6.
// APP_VERSION is defined by scripts/build.js.

(function start() {
  var VIEWS = ['single', '3pi', 'product'];
  var state = {
    data: sampleRoadmap(),
    view: 'single',
    startIndex: 0,
    productCount: 6
  };

  function byId(id) { return document.getElementById(id); }

  // Keeps what the user chose valid for the current data (the number of PIs can change later).
  function clampState() {
    var range = viewRange(state.data.pis, state.view, state.startIndex, state.productCount);
    state.startIndex = range.startIndex;
  }

  // Feature and enabler names wrap, so a bar is as tall as its text needs. The browser is the only thing that
  // knows how tall that is, so after drawing we measure every bar and let fitFeatureLanes() (pure, tested)
  // decide where each lane goes: a taller bar pushes the lanes below it down instead of overlapping them.
  function fitFeatureBars() {
    var track = byId('board').querySelector('.feat-track');
    if (!track) return;
    var bars = Array.prototype.slice.call(track.querySelectorAll('.bar.feat'));
    var markers = Array.prototype.slice.call(track.querySelectorAll('.nb'));
    if (!bars.length) return;

    // 1. a bar too narrow for its name shows only its ID badge (decided from its width, which does not depend on
    //    its text, so this cannot flip back and forth); then let every bar take the height its content needs
    bars.forEach(function (bar) {
      bar.classList.toggle('compact', !featureShowsText(bar.getBoundingClientRect().width));
      bar.style.height = 'auto';
    });
    // 2. measure (all reads first, then all writes, so the browser lays out the page only once)
    var measured = bars.map(function (bar) {
      return { lane: parseInt(bar.getAttribute('data-lane'), 10) || 0, height: bar.getBoundingClientRect().height };
    });
    var fit = fitFeatureLanes(measured);
    // 3. place everything
    bars.forEach(function (bar, i) { bar.style.top = fit.barTops[i] + 'px'; });
    markers.forEach(function (marker) {
      var lane = fit.lanes[parseInt(marker.getAttribute('data-lane'), 10) || 0];
      if (lane) marker.style.top = (lane.top + BOARD_ROWS.featureMarkerTop) + 'px';
    });
    track.parentNode.style.height = fit.rowHeight + 'px';
  }

  function draw() {
    clampState();
    var model = buildBoard(state.data, state.view, state.startIndex, state.productCount);

    document.title = state.data.title;
    byId('roadmap-title').textContent = state.data.title;
    byId('board').innerHTML = boardHtml(model);
    byId('legend').innerHTML = legendHtml(model);
    fitFeatureBars();

    Array.prototype.forEach.call(byId('tabs').children, function (button) {
      var on = button.getAttribute('data-view') === state.view;
      button.classList.toggle('on', on);
      button.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    var c = model.controls;
    byId('start-pi').innerHTML = optionsHtml(c.startPicker);
    byId('start-wrap').hidden = !c.startPicker.visible;
    byId('pi-count').innerHTML = optionsHtml(c.countPicker);
    byId('count-wrap').hidden = !c.countPicker.visible;
  }

  byId('tabs').addEventListener('click', function (event) {
    var view = event.target.getAttribute && event.target.getAttribute('data-view');
    if (VIEWS.indexOf(view) !== -1) {
      state.view = view;
      draw();
    }
  });
  byId('start-pi').addEventListener('change', function (event) {
    state.startIndex = parseInt(event.target.value, 10) || 0;
    draw();
  });
  byId('pi-count').addEventListener('change', function (event) {
    state.productCount = parseInt(event.target.value, 10) || 6;
    draw();
  });

  // A narrower or wider window changes how names wrap, so the bars are measured again. Waiting for a pause in
  // resizing keeps this cheap; only the feature row is touched, so nothing else flickers.
  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fitFeatureBars, 60);
  });
  // The page's fonts can arrive after the first draw and change the text width, so fit once more when ready.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitFeatureBars);

  draw();
})();
