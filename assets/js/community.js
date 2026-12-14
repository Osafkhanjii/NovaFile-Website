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

  function linkBtn(label, cls) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "btn-link" + (cls ? " " + cls : "");
    b.textContent = label;
    return b;
  }

  /* Ask "are you sure?" in place (no browser dialog): the actions in `bar`
   * are swapped for "<question> Yes / No" until one is chosen. */
  function confirmInline(bar, question, yesLabel, onYes) {
    var saved = Array.prototype.slice.call(bar.childNodes);
    bar.textContent = "";
    var q = document.createElement("span");
    q.className = "confirm-q";
    q.textContent = question;
    var yes = linkBtn(yesLabel, "is-danger");
    var no = linkBtn("Cancel");
    bar.appendChild(q); bar.appendChild(yes); bar.appendChild(no);
    function restore() { bar.textContent = ""; saved.forEach(function (n) { bar.appendChild(n); }); }
    no.addEventListener("click", restore);
    yes.addEventListener("click", function () { yes.disabled = no.disabled = true; onYes(restore); });
    no.focus();
  }

  function authFail(err) {
    if (err.status === 401) { setSession(null); syncForms(); lockRating(0); msg(loginForm, "Please sign in again.", true); return true; }
    return false;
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
    if (c.edited) {
      var ed = document.createElement("span");
      ed.className = "comment-edited";
      ed.textContent = "(edited)";
      head.appendChild(ed);
    }
    var p = document.createElement("p");
    p.textContent = c.text;                    // textContent: never HTML
    li.appendChild(head); li.appendChild(p);
    if (c.mine) li.appendChild(ownActions(c, li, p));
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
      if (c.reply.edited) {
        var red = document.createElement("span");
        red.className = "comment-edited";
        red.textContent = "(edited)";
        rh.appendChild(red);
      }
      var rtext = document.createElement("p");
      rtext.textContent = c.reply.text;
      rp.appendChild(rh); rp.appendChild(rtext);
      li.appendChild(rp);
    }
    return li;
  }

  /* Edit / Delete on the visitor's own comment. */
  function ownActions(c, li, p) {
    var bar = document.createElement("div");
    bar.className = "comment-actions-own";
    var edit = linkBtn("Edit");
    var del = linkBtn("Delete", "is-danger");
    var status = document.createElement("span");
    status.className = "comment-msg";
    bar.appendChild(edit); bar.appendChild(del); bar.appendChild(status);

    edit.addEventListener("click", function () {
      var s = getSession();
      if (!s) return;
      var ta = document.createElement("textarea");
      ta.className = "comment-edit";
      ta.maxLength = 1000;
      ta.value = c.text;
      var save = document.createElement("button");
      save.type = "button";
      save.className = "btn btn-primary btn-sm";
      save.textContent = "Save changes";
      var cancel = linkBtn("Cancel");
      var row = document.createElement("div");
      row.className = "comment-actions-own";
      row.appendChild(save); row.appendChild(cancel);
      p.hidden = true; bar.hidden = true;
      li.insertBefore(ta, bar); li.insertBefore(row, bar);
      ta.focus();
      function close() { ta.remove(); row.remove(); p.hidden = false; bar.hidden = false; }
      cancel.addEventListener("click", close);
      save.addEventListener("click", function () {
        if (ta.value.trim() === c.text) { close(); return; }
        save.disabled = true;
        api("/api/comments?id=" + encodeURIComponent(c.id), { method: "PATCH", token: s.token, body: { text: ta.value } })
          .then(load)
          .catch(function (err) {
            save.disabled = false;
            if (authFail(err)) return;
            status.classList.add("is-error");
            status.textContent = err.message;
            close();
          });
      });
    });

    del.addEventListener("click", function () {
      confirmInline(bar, "Delete this comment?", "Yes, delete", function (restore) {
        var s = getSession();
        if (!s) return;
        api("/api/comments?id=" + encodeURIComponent(c.id), { method: "DELETE", token: s.token })
          .then(load)
          .catch(function (err) {
            restore();
            if (authFail(err)) return;
            status.classList.add("is-error");
            status.textContent = err.message;
          });
      });
    });
    return bar;
  }

  function setCount(n) {
    countEl.textContent = n === 1 ? "1 comment" : n + " comments";
  }

  function load() {
    var ses = getSession();
    api("/api/comments", { token: ses ? ses.token : "" }).then(function (data) {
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
  var rateActions = document.createElement("span");
  rateActions.className = "comment-actions-own";
  rateMsg.parentNode.appendChild(rateActions);
  var rateNote = box.querySelector("[data-rating-note]");
  var myRating = 0;      // saved rating (0 = none)
  var editing = false;   // true while choosing a new value for an existing rating
  var pending = 0;       // value picked while editing, not saved yet
  var busy = false;

  function canPick() { return !busy && (myRating === 0 || editing); }

  function setNote(t) { if (rateNote) rateNote.textContent = t; }

  /* Draw the rating area for the current state. */
  function lockRating(v) {
    myRating = v;
    editing = false;
    pending = 0;
    renderRating();
  }

  function renderRating() {
    var picking = canPick();
    rateEl.classList.toggle("is-locked", !picking);
    rateEl.setAttribute("aria-readonly", picking ? "false" : "true");
    paintInput(editing && pending ? pending : myRating);
    rateActions.textContent = "";
    rateMsg.classList.remove("is-error");
    if (!getSession()) { rateMsg.textContent = ""; return; }
    if (myRating && !editing) {
      rateMsg.textContent = "You rated " + myRating + " / 5.";
      var change = linkBtn("Change rating");
      var remove = linkBtn("Remove rating", "is-danger");
      rateActions.appendChild(change); rateActions.appendChild(remove);
      change.addEventListener("click", function () { editing = true; pending = myRating; renderRating(); rateEl.focus(); });
      remove.addEventListener("click", function () {
        confirmInline(rateActions, "Remove your rating?", "Yes, remove", function (restore) {
          sendRating("DELETE", null, restore);
        });
      });
      setNote("Made a mistake? Use Change rating or Remove rating. You can comment as often as you like.");
    } else if (editing) {
      rateMsg.textContent = pending ? "New rating: " + pending + " / 5" : "";
      var save = document.createElement("button");
      save.type = "button";
      save.className = "btn btn-primary btn-sm";
      save.textContent = "Save rating";
      save.disabled = !pending || pending === myRating;
      var cancel = linkBtn("Cancel");
      rateActions.appendChild(save); rateActions.appendChild(cancel);
      save.addEventListener("click", function () { sendRating("PUT", pending); });
      cancel.addEventListener("click", function () { lockRating(myRating); });
      setNote("Click the stars to pick a new rating (half stars allowed), then press Save rating.");
    } else {
      rateMsg.textContent = "";
      setNote("Click a star to rate (half stars allowed). You can change or remove it later. You can comment as often as you like.");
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
    }).catch(function () {});
  }

  /* POST = first rating, PUT = change, DELETE = remove. */
  function sendRating(method, v, onFail) {
    var s = getSession();
    if (!s) { syncForms(); return; }
    busy = true;
    rateMsg.classList.remove("is-error");
    rateMsg.textContent = "Saving…";
    api("/api/ratings", { method: method, token: s.token, body: v ? { stars: v } : undefined })
      .then(function (d) {
        busy = false;
        showSummary(d);
        lockRating(d.mine || 0);
        if (method === "DELETE") rateMsg.textContent = "Your rating was removed.";
        load();
      }).catch(function (err) {
        busy = false;
        if (onFail) onFail();
        if (authFail(err)) return;
        if (err.status === 409 || err.status === 404) { loadRatings(); return; }
        renderRating();
        rateMsg.classList.add("is-error");
        rateMsg.textContent = err.message === "offline" ? "Rating is not available right now." : err.message;
      });
  }

  function pick(v) {
    if (!canPick()) return;
    if (!getSession()) { syncForms(); return; }
    if (editing) { pending = v; renderRating(); return; }   // change: needs Save
    paintInput(v);
    sendRating("POST", v);                                   // first rating
  }

  rateEl.addEventListener("mousemove", function (e) { if (canPick()) paintInput(valueAt(e)); });
  rateEl.addEventListener("mouseleave", function () { paintInput(editing && pending ? pending : myRating); });
  rateEl.addEventListener("click", function (e) { pick(valueAt(e)); });
  rateEl.addEventListener("keydown", function (e) {
    if (!canPick()) return;
    var v = editing ? pending : myRating;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") v = Math.min(5, (v || 0) + 0.5);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") v = Math.max(0.5, (v || 1) - 0.5);
    else if (e.key === "Home") v = 0.5;
    else if (e.key === "End") v = 5;
    else return;
    e.preventDefault();
    pick(v);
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
        load();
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
    load();
    try { google.accounts.id.disableAutoSelect(); } catch (e) {}
    syncForms();
  });

  syncForms();
  setupGoogle();
  load();
  loadRatings();
})();
