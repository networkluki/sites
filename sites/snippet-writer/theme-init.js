// Runs as a blocking classic script in <head> so the saved theme applies before the
// first paint (no light flash in dark mode). The CSP forbids inline scripts.
(function () {
  "use strict";
  var theme = "system";
  try {
    var saved = window.localStorage.getItem("sites.snippet-writer.theme");
    if (saved === "light" || saved === "dark" || saved === "system") theme = saved;
  } catch (error) {
    // Storage blocked: follow the system setting.
  }
  document.documentElement.setAttribute("data-theme", theme);
})();
