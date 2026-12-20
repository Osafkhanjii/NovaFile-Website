/* NovaFile site behaviour: mobile nav, download-link wiring, hero screenshot probe. */
(function () {
  "use strict";

  /* ---------- Mobile navigation ---------- */
  var toggle = document.querySelector("[data-nav-toggle]");
  var nav = document.getElementById("site-nav");

  function setNav(open) {
    if (!toggle || !nav) return;
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    nav.classList.toggle("is-open", open);
  }

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      setNav(toggle.getAttribute("aria-expanded") !== "true");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") setNav(false);
    });
    document.addEventListener("click", function (e) {
      if (!nav.classList.contains("is-open")) return;
      if (nav.contains(e.target) || toggle.contains(e.target)) return;
      setNav(false);
    });
    // Reset when resizing up to the desktop layout.
    window.addEventListener("resize", function () {
      if (window.matchMedia("(min-width: 861px)").matches) setNav(false);
    });
  }

  /* ---------- Release configuration ---------- */
  var cfg = window.NOVA_CONFIG || { version: "", downloadUrl: "", installerSize: "" };

  // Fill version / size slots marked data-version, data-installer-size.
  document.querySelectorAll("[data-version]").forEach(function (el) {
    el.textContent = cfg.version;
  });
  document.querySelectorAll("[data-installer-size]").forEach(function (el) {
    el.textContent = cfg.installerSize;
  });
  document.querySelectorAll("[data-sha256]").forEach(function (el) {
    if (cfg.sha256) el.textContent = cfg.sha256;
  });

  // Wire download links. With no published URL they keep pointing at the
  // Download page (a real route); with a URL they become direct downloads
  // and the Download page's primary button replaces the placeholder notice.
  var hasUrl = !!cfg.downloadUrl;
  if (hasUrl) {
    document.querySelectorAll("[data-download]").forEach(function (a) {
      a.setAttribute("href", cfg.downloadUrl);
      a.setAttribute("download", "");
    });
    document.querySelectorAll("[data-download-placeholder]").forEach(function (el) {
      el.hidden = true;
    });
    document.querySelectorAll("[data-download-cta]").forEach(function (el) {
      el.hidden = false;
    });
  }

  // Backup downloads (website mirror + ZIP) for networks that block the
  // main link.  A link whose URL is not configured stays hidden.
  var alts = { mirror: cfg.mirrorUrl, zip: cfg.zipUrl };
  document.querySelectorAll("[data-download-alt]").forEach(function (a) {
    var url = alts[a.getAttribute("data-download-alt")];
    if (url) {
      a.setAttribute("href", url);
      a.setAttribute("download", "");
      a.hidden = false;
    }
  });
  document.querySelectorAll("[data-download-alts]").forEach(function (el) {
    el.hidden = !(cfg.mirrorUrl || cfg.zipUrl);
  });
  document.querySelectorAll("[data-zip-size]").forEach(function (el) {
    if (cfg.zipSize) el.textContent = cfg.zipSize;
  });

  /* ---------- Hero screenshot ----------
   * A real screenshot appears automatically once assets/img/app-screenshot.png
   * exists; until then the clearly marked placeholder stays visible. */
  var shotSlot = document.querySelector("[data-shot-slot]");
  if (shotSlot) {
    var probe = new Image();
    probe.onload = function () {
      var img = document.createElement("img");
      img.src = probe.src;
      img.alt =
        "NovaFile main window showing two folder tabs, the breadcrumb " +
        "address bar, and the sidebar with recents, bookmarks, storage, " +
        "and places.";
      img.width = 1320;
      img.height = 830;
      img.decoding = "async";
      shotSlot.classList.add("has-shot");
      shotSlot.appendChild(img);
      var ph = shotSlot.querySelector("[data-shot-placeholder]");
      if (ph) ph.remove();
    };
    probe.src = "assets/img/app-screenshot.png";
  }

  /* ---------- Feature demo loops ----------
   * Each card's clip loads and plays only while it is on screen, and
   * pauses when scrolled away. With reduced motion requested, nothing
   * autoplays: the poster shows and the visitor gets the play controls. */
  var demos = document.querySelectorAll("[data-feature-video]");
  if (demos.length) {
    var still = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || !("IntersectionObserver" in window)) {
      demos.forEach(function (v) {
        v.controls = true;
        if (!still) { v.preload = "metadata"; v.autoplay = true; }
      });
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var v = e.target;
          if (e.isIntersecting) {
            var p = v.play();
            if (p && p.catch) p.catch(function () { v.controls = true; });
          } else if (!v.paused) {
            v.pause();
          }
        });
      }, { rootMargin: "120px 0px", threshold: 0.25 });
      demos.forEach(function (v) { io.observe(v); });
    }
  }

  /* ---------- Click a demo clip to see it larger ---------- */
  demos.forEach(enlarge);
  document.querySelectorAll("[data-feature-gif]").forEach(enlarge);
  function enlarge(v) {
    v.addEventListener("click", function () {
      if (v.controls) return;                  // reduced motion: native controls handle clicks
      var box = document.createElement("div");
      box.className = "media-lightbox";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      box.setAttribute("aria-label", (v.getAttribute("aria-label") || v.alt || "Demo") + " (click or press Escape to close)");
      box.tabIndex = -1;
      var big;
      if (v.tagName === "IMG") {
        big = document.createElement("img");
        big.alt = v.alt;
        big.src = v.currentSrc || v.src;
      } else {
        big = document.createElement("video");
        big.muted = true;
        big.loop = true;
        big.autoplay = true;
        big.playsInline = true;
        big.poster = v.poster;
        big.src = v.currentSrc || v.querySelector("source").src;
      }
      box.appendChild(big);
      function close() {
        document.removeEventListener("keydown", onKey);
        box.remove();
        v.focus && v.focus();
      }
      function onKey(e) { if (e.key === "Escape") close(); }
      box.addEventListener("click", close);
      document.addEventListener("keydown", onKey);
      document.body.appendChild(box);
      box.focus();
    });
  }

  /* ---------- Day / night theme ----------
   * Light is the default. The choice is remembered (localStorage) and
   * applied before first paint by the small script in each page's head. */
  var themeBtn = document.querySelector("[data-theme-toggle]");
  if (themeBtn) {
    var meta = document.querySelector('meta[name="theme-color"]');
    var syncTheme = function () {
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      themeBtn.setAttribute("aria-pressed", dark ? "true" : "false");
      themeBtn.title = dark ? "Switch to day mode" : "Switch to night mode";
      if (meta) meta.setAttribute("content", dark ? "#0e1116" : "#ffffff");
    };
    syncTheme();
    themeBtn.addEventListener("click", function () {
      var dark = document.documentElement.getAttribute("data-theme") !== "dark";
      if (dark) document.documentElement.setAttribute("data-theme", "dark");
      else document.documentElement.removeAttribute("data-theme");
      try { localStorage.setItem("nf-theme", dark ? "dark" : "light"); } catch (e) {}
      syncTheme();
    });
  }

  /* ---------- Copyright year ---------- */
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });
})();
