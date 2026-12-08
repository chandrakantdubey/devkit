(function () {
  var theme = "system";
  try {
    var stored = localStorage.getItem("devkit.theme");
    if (stored === "dark" || stored === "light" || stored === "system") theme = stored;
  } catch {
    theme = "system";
  }
  document.documentElement.dataset.theme = theme;
})();
