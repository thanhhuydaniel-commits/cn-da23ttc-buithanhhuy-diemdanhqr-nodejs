(() => {
  const theme = new URLSearchParams(location.search).get("giao-dien");
  const explicit = theme === "gon" || theme === "day-du";
  const key = "qr-attendance-giao-dien";
  let selected = explicit ? theme : "gon";

  try {
    if (explicit) localStorage.setItem(key, selected);
    else selected = localStorage.getItem(key) || selected;
  } catch {
    // A query parameter still works when browser storage is unavailable.
  }

  if (selected === "day-du") {
    document.getElementById("giao-dien-gon").media = "not all";
  }
})();
