/* Iowa AT PAC — minimal site JS (no dependencies) */
(function () {
  "use strict";

  // --- Mobile navigation toggle ---
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    // Close the menu after following a link on mobile
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A" && nav.classList.contains("open")) {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  // --- Photo placeholders ---
  // Any .photo that contains an <img> whose file is missing (or has no
  // real src yet) falls back to a styled placeholder using data-label.
  document.querySelectorAll(".photo").forEach(function (box) {
    var img = box.querySelector("img");
    if (!img) { box.classList.add("is-empty"); return; }
    var markEmpty = function () { img.style.display = "none"; box.classList.add("is-empty"); };
    if (!img.getAttribute("src")) { markEmpty(); return; }
    img.addEventListener("error", markEmpty);
    // Catch images that failed before this script ran
    if (img.complete && img.naturalWidth === 0) { markEmpty(); }
  });

  // --- Current year in the footer ---
  var yr = String(new Date().getFullYear());
  document.querySelectorAll(".year").forEach(function (el) { el.textContent = yr; });
})();
