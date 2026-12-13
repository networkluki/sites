// Runs before first paint (classic, non-deferred script) so the saved theme
// applies without a flash. Kept tiny; everything else lives in app.js.
(function () {
  "use strict";
  var root = document.documentElement;
  root.classList.add("js");
  var theme = null;
  try {
    theme = window.localStorage.getItem("sites.landing-page.theme");
  } catch (e) {
    theme = null; // storage blocked
  }
  if (theme !== "light" && theme !== "dark") {
    theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  root.setAttribute("data-theme", theme);
})();
