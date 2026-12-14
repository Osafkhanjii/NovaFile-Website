/* NovaFile community: visitor sign-in (name + email), comments, and
 * download tracking. Talks to the Netlify functions under /api/.
 * On a host without those functions the comments box explains that
 * comments are unavailable and downloads work exactly as before. */
(function () {
  "use strict";

  var KEY = "nf-session";

  function getSession() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || "null");
      return s && s.token ? s : null;
    } catch (e) { return null; }
  }
  function setSession(s) {
    try {
      if (s) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }

  function api(path, opts) {
    opts = opts || {};
    var headers = { "content-type": "application/json" };
    if (opts.token) headers.authorization = "Bearer " + opts.token;
    return fetch(path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      var ct = r.headers.get("content-type") || "";
      if (ct.indexOf("application/json") < 0) throw new Error("offline");
      return r.json().then(function (data) {
        if (!r.ok) { var e = new Error(data.error || "Request failed"); e.status = r.status; throw e; }
        return data;
      });
    });
  }

  /* ---------- Download tracking ---------- */
  function track(a) {
    var href = a.getAttribute("href") || "";
    if (!href || /download\.html$/.test(href)) return;   // not a real file link
    var kind = a.getAttribute("data-download-alt") || "main";
    var s = getSession();
    var body = JSON.stringify({
      file: href.split("/").pop().split("?")[0],
      kind: kind,
      token: s ? s.token : undefined
    });
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/download", new Blob([body], { type: "application/json" }));
      } else {
        fetch("/api/download", { method: "POST", body: body, keepalive: true,
          headers: { "content-type": "application/json" } });
      }
    } catch (e) {}
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-download], a[data-download-alt]");
    if (a) track(a);
  });

  /* ---------- Comments ---------- */
  var box = document.querySelector("[data-comments]");
  if (!box) return;

  var listEl = box.querySelector("[data-comments-list]");
  var countEl = box.querySelector("[data-comments-count]");
  var loginForm = box.querySelector("[data-login-form]");
  var postForm = box.querySelector("[data-post-form]");
  var whoEl = box.querySelector("[data-who]");
  var signOut = box.querySelector("[data-sign-out]");

  function msg(form, text, isError) {
    var el = form.querySelector("[data-form-msg]");
    el.textContent = text || "";
    el.classList.toggle("is-error", !!isError);
  }

  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) +
      ", " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }

  function renderComment(c) {
    var li = document.createElement("li");
    li.className = "comment";
    var head = document.createElement("div");
    head.className = "comment-head";
    var av = document.createElement("span");
    av.className = "comment-avatar";
    av.setAttribute("aria-hidden", "true");
    av.textContent = (c.name || "?").trim().charAt(0).toUpperCase();
    var name = document.createElement("strong");
    name.textContent = c.name;
    var time = document.createElement("time");
    time.dateTime = c.at;
    time.textContent = fmtDate(c.at);
    head.appendChild(av); head.appendChild(name);
    if (c.stars) {
      var st = document.createElement("span");
      st.className = "stars stars-sm";
      st.style.setProperty("--rating", c.stars);
      st.setAttribute("role", "img");
      st.setAttribute("aria-label", "Rated " + c.stars + " out of 5");
      head.appendChild(st);
    }
    head.appendChild(time);
    var p = document.createElement("p");
    p.textContent = c.text;                    // textContent: never HTML
    li.appendChild(head); li.appendChild(p);
    if (c.reply && c.reply.text) {
      var rp = document.createElement("div");
      rp.className = "comment-reply";
      var rh = document.createElement("div");
      rh.className = "comment-head";
      var rn = document.createElement("strong");
      rn.textContent = "NovaFile";
      var badge = document.createElement("span");
      badge.className = "admin-badge";
      badge.textContent = "Admin";
      var rt = document.createElement("time");
      rt.dateTime = c.reply.at;
      rt.textContent = fmtDate(c.reply.at);
      rh.appendChild(rn); rh.appendChild(badge); rh.appendChild(rt);
      var rtext = document.createElement("p");
      rtext.textContent = c.reply.text;
      rp.appendChild(rh); rp.appendChild(rtext);
      li.appendChild(rp);
    }
    return li;
  }

  function setCount(n) {
    countEl.textContent = n === 1 ? "1 comment" : n + " comments";
  }

  function load() {
    api("/api/comments").then(function (data) {
      listEl.textContent = "";
      data.comments.forEach(function (c) { listEl.appendChild(renderComment(c)); });
      if (!data.comments.length) {
        var li = document.createElement("li");
        li.className = "comment-empty muted";
        li.textContent = "No comments yet. Be the first to share what you think.";
        listEl.appendChild(li);
      }
      setCount(data.comments.length);
    }).catch(function () {
      listEl.innerHTML = '<li class="comment-empty muted">Comments are not available right now.</li>';
      countEl.textContent = "";
      loginForm.hidden = true;
      postForm.hidden = true;
      box.querySelector("[data-rating-summary]").hidden = true;
    });
  }

  /* ---------- Ratings (half stars) ---------- */
  var avgEl = box.querySelector("[data-rating-average]");
  var avgStars = box.querySelector("[data-rating-stars]");
  var ratingCountEl = box.querySelector("[data-rating-count]");
  var rateEl = box.querySelector("[data-rating-input]");
  var rateMsg = box.querySelector("[data-rating-msg]");
  var myRating = 0;
  var locked = false;

  function lockRating(v) {
    myRating = v;
    locked = v > 0;
    rateEl.classList.toggle("is-locked", locked);
    rateEl.setAttribute("aria-readonly", locked ? "true" : "false");
    var note = box.querySelector("[data-rating-note]");
    if (note) note.textContent = locked
      ? "You can rate only once. You can comment as often as you like."
      : "Click a star to rate (half stars allowed). You can rate only once. You can comment as often as you like.";
    paintInput(v);
    if (locked) {
      rateMsg.classList.remove("is-error");
      rateMsg.textContent = "You rated " + v + " / 5. Thank you!";
    }
  }

  function showSummary(d) {
    avgEl.textContent = d.count ? d.average.toFixed(1) : "\u2013";
    avgStars.style.setProperty("--rating", d.count ? d.average : 0);
    avgStars.setAttribute("aria-hidden", "false");
    avgStars.setAttribute("role", "img");
    avgStars.setAttribute("aria-label", d.count ? "Average " + d.average + " out of 5" : "No ratings yet");
    ratingCountEl.textContent = d.count === 0 ? "No ratings yet" : d.count === 1 ? "1 rating" : d.count + " ratings";
  }

  function paintInput(v) {
    rateEl.style.setProperty("--rating", v);
    rateEl.setAttribute("aria-valuenow", String(v));
    rateEl.setAttribute("aria-valuetext", v ? v + " out of 5 stars" : "Not rated");
  }

  function valueAt(e) {
    var r = rateEl.getBoundingClientRect();
    var x = Math.min(Math.max(e.clientX - r.left, 0), r.width);
    return Math.min(5, Math.max(0.5, Math.ceil((x / r.width) * 10) / 2));
  }

  function loadRatings() {
    var s = getSession();
    api("/api/ratings", { token: s ? s.token : "" }).then(function (d) {
      showSummary(d);
      lockRating(d.mine || 0);
      if (!locked) rateMsg.textContent = "";
    }).catch(function () {});
  }

  function saveRating(v) {
    if (locked) return;
    var s = getSession();
    if (!s) { syncForms(); return; }
    paintInput(v);
    rateMsg.classList.remove("is-error");
    rateMsg.textContent = "Saving…";
    api("/api/ratings", { method: "POST", token: s.token, body: { stars: v } }).then(function (d) {
      showSummary(d);
      lockRating(d.mine);
      load();
    }).catch(function (err) {
      paintInput(myRating);
      if (err.status === 409) { loadRatings(); return; }
      if (err.status === 401) { setSession(null); syncForms(); msg(loginForm, "Please sign in again.", true); return; }
      rateMsg.classList.add("is-error");
      rateMsg.textContent = err.message === "offline" ? "Rating is not available right now." : err.message;
    });
  }

  rateEl.addEventListener("mousemove", function (e) { if (!locked) paintInput(valueAt(e)); });
  rateEl.addEventListener("mouseleave", function () { paintInput(myRating); });
  rateEl.addEventListener("click", function (e) { saveRating(valueAt(e)); });
  rateEl.addEventListener("keydown", function (e) {
    if (locked) return;
    var v = myRating;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") v = Math.min(5, (v || 0) + 0.5);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") v = Math.max(0.5, (v || 1) - 0.5);
    else if (e.key === "Home") v = 0.5;
    else if (e.key === "End") v = 5;
    else return;
    e.preventDefault();
    saveRating(v);
  });

  function syncForms() {
    var s = getSession();
    loginForm.hidden = !!s;
    postForm.hidden = !s;
    if (s) whoEl.textContent = s.name + " (" + s.email + ")";
  }

  /* Google Sign-In: Google returns an ID token, the server verifies it
   * with Google and only then issues our session. */
  function onGoogle(resp) {
    msg(loginForm, "Signing in…");
    api("/api/login", { method: "POST", body: { credential: resp.credential } })
      .then(function (data) {
        setSession(data);
        loadRatings();
        msg(loginForm, "");
        syncForms();
        postForm.elements.text.focus();
      }).catch(function (err) {
        msg(loginForm, err.message === "offline" ? "Sign-in is not available right now." : err.message, true);
      });
  }

  function setupGoogle() {
    api("/api/config").then(function (cfg) {
      if (!cfg.googleClientId) { msg(loginForm, "Sign-in is not available right now.", true); return; }
      var s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = function () {
        google.accounts.id.initialize({ client_id: cfg.googleClientId, callback: onGoogle });
        var dark = document.documentElement.getAttribute("data-theme") === "dark";
        google.accounts.id.renderButton(loginForm.querySelector("[data-google-button]"), {
          theme: dark ? "filled_black" : "outline", size: "large", text: "signin_with", shape: "rectangular"
        });
      };
      s.onerror = function () { msg(loginForm, "Could not load Google sign-in. Check your connection.", true); };
      document.head.appendChild(s);
    }).catch(function () {});
  }

  postForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var s = getSession();
    if (!s) { syncForms(); return; }
    var btn = postForm.querySelector("button[type=submit]");
    btn.disabled = true;
    msg(postForm, "Posting…");
    api("/api/comments", { method: "POST", token: s.token, body: { text: postForm.elements.text.value } })
      .then(function () {
        postForm.reset();
        msg(postForm, "Thanks — your comment is posted.");
        load();
      }).catch(function (err) {
        if (err.status === 401) { setSession(null); syncForms(); msg(loginForm, "Please sign in again.", true); return; }
        msg(postForm, err.message === "offline" ? "Posting is not available right now." : err.message, true);
      }).then(function () { btn.disabled = false; });
  });

  signOut.addEventListener("click", function () {
    setSession(null);
    lockRating(0);
    rateMsg.textContent = "";
    try { google.accounts.id.disableAutoSelect(); } catch (e) {}
    syncForms();
  });

  syncForms();
  setupGoogle();
  load();
  loadRatings();
})();
