// Entry point. NOT pure: touches the page.
// M1 scaffold only: proves the build pipeline works. The real board arrives in milestone M3.
// APP_VERSION is defined by scripts/build.js.

(function start() {
  var app = document.getElementById('app');
  app.innerHTML =
    '<h1>SAFe Roadmap</h1>' +
    '<p>Build scaffold v' + APP_VERSION + ' (milestone M1). The roadmap board is not built yet.</p>' +
    '<p>The working UI prototype is <code>src/ui-prototype/index.html</code>.</p>';
})();
