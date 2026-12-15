// Loaded from index.html (kept out of inline <script> so the CSP can forbid inline scripts).
// Only the dark-mode class lives here, so the first paint has the right colours. Reloading into a new
// version after a deploy is handled once, with a loop guard, in src/lib/appUpdate.ts (an unguarded
// reload here used to loop forever whenever a page file failed to load, e.g. on a weak connection).
(function() {
  try {
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    }
  } catch(e) {}
})();
