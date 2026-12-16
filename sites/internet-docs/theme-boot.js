// Runs before the page is drawn so a stored theme applies without a flash of the other one.
// Only "light" and "dark" are accepted; anything else means "follow the system".
(function () {
  try {
    var theme = window.localStorage.getItem("sites.internet-docs.theme");
    if (theme === "light" || theme === "dark") document.documentElement.setAttribute("data-theme", theme);
  } catch (error) {
    // Storage may be blocked; the system theme is used then.
  }
})();
