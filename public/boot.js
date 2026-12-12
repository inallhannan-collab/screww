// Loaded from index.html (kept out of inline <script> so the CSP can forbid inline scripts).
(function() {
  try {
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    }
  } catch(e) {}

  // Automatic self-healing for stale cached assets across deployments
  window.addEventListener('vite:preloadError', function(event) {
    event.preventDefault();
    window.location.reload();
  });
  window.addEventListener('error', function(event) {
    var msg = (event && event.message) || '';
    if (
      msg.indexOf('Failed to fetch dynamically imported module') !== -1 ||
      msg.indexOf('Importing a module script failed') !== -1 ||
      msg.indexOf('Expected a JavaScript module script') !== -1
    ) {
      var lastReload = sessionStorage.getItem('screww_chunk_reload');
      var now = Date.now();
      if (!lastReload || (now - parseInt(lastReload, 10)) > 10000) {
        sessionStorage.setItem('screww_chunk_reload', String(now));
        window.location.reload();
      }
    }
  });
})();
