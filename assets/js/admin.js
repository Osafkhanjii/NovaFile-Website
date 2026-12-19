/* NovaFile admin dashboard: download counts, users, sign-ins, comments.
 * The admin token lives in sessionStorage only (gone when the tab closes). */
(function () {
  "use strict";

  var KEY = "nf-admin";
  var loginForm = document.querySelector("[data-admin-login]");
  var panel = document.querySelector("[data-admin-panel]");

  function token() { try { return sessionStorage.getItem(KEY) || ""; } catch (e) { return ""; } }
  function setToken(t) {
    try { if (t) sessionStorage.setItem(KEY, t); else sessionStorage.removeItem(KEY); } catch (e) {}
  }

  function call(method, path, body) {
    var h = { "content-type": "application/json" };
    if (token()) h.authorization = "Bearer " + token();
    return fetch(path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) { var e = new Error(d.error || "Request failed (" + r.status + ")"); e.status = r.status; throw e; }
          return d;
        });
      });
  }

  function msg(text, err) {
    var el = loginForm.querySelector("[data-form-msg]");
    el.textContent = text || "";
    el.classList.toggle("is-error", !!err);
  }

  function when(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  }

  function row(cells, wrapLast) {
    var tr = document.createElement("tr");
    cells.forEach(function (c, i) {
      var td = document.createElement("td");
      if (c instanceof Node) td.appendChild(c);
      else td.textContent = c == null || c === "" ? "—" : String(c);
      if (wrapLast && i === wrapLast) td.className = "wrap";
      tr.appendChild(td);
    });
    return tr;
  }

  function fill(name, items, toCells, wrapCol) {
    var tb = document.querySelector('[data-rows="' + name + '"]');
    tb.textContent = "";
    items.forEach(function (it) { tb.appendChild(row(toCells(it), wrapCol)); });
    if (!items.length) {
      var tr = document.createElement("tr");
      var td = document.createElement("td");
      td.colSpan = 6; td.className = "muted"; td.textContent = "Nothing yet.";
      tr.appendChild(td); tb.appendChild(tr);
    }
    var n = document.querySelector('[data-n="' + name + '"]');
    if (n) n.textContent = "(" + items.length + ")";
  }

  var SOURCE = { main: "GitHub", mirror: "Website mirror", zip: "ZIP" };

  function statBoxes(selector, stats) {
    var box = document.querySelector(selector);
    box.textContent = "";
    stats.forEach(function (s) {
      var div = document.createElement("div");
      div.className = "admin-stat";
      var b = document.createElement("b"); b.textContent = String(s[0]);
      var sp = document.createElement("span"); sp.textContent = s[1];
      div.appendChild(b); div.appendChild(sp); box.appendChild(div);
    });
  }

  /* App users (anonymous usage count). Loaded on its own, so a failure
   * here only shows a note in this block. */
  function loadUsage() {
    var note = document.querySelector("[data-usage-msg]");
    return call("GET", "/api/admin/usage").then(function (d) {
      var t = d.totals;
      note.textContent = "Each copy of the app is counted once. Days are in UTC.";
      statBoxes("[data-usage-stats]", [
        [t.users, "Total app users"],
        [t.newToday, "New today"],
        [t.new7, "New in 7 days"],
        [t.new30, "New in 30 days"],
        [t.activeToday, "Active today"],
        [t.active7, "Active in 7 days"],
        [t.active30, "Active in 30 days"]
      ]);
      fill("appversions", d.versions, function (v) { return [v.version, v.users]; });
      fill("appusers", d.users, function (u) {
        return [u.id, when(u.firstSeen), when(u.lastSeen), u.days, u.version];
      });
    }).catch(function (e) { note.textContent = "Could not load app users: " + e.message; });
  }

  function render(d) {
    var t = d.totals;
    var stats = [
      [t.downloads, "Total downloads"],
      [t.signedInDownloads, "By signed-in users"],
      [t.anonymousDownloads, "Anonymous downloads"],
      [t.users, "Users"],
      [t.logins, "Sign-ins"],
      [t.comments, "Comments"],
      [t.ratings ? t.averageRating.toFixed(1) + " \u2605" : "\u2013", "Average rating (" + (t.ratings || 0) + ")"]
    ];
    statBoxes("[data-stats]", stats);

    fill("users", d.users, function (u) {
      return [u.name, u.email, when(u.firstLogin), when(u.lastLogin), u.logins || 0, u.downloads || 0];
    });
    fill("downloads", d.downloads, function (x) {
      return [when(x.at), x.name || "Anonymous", x.email, x.file, SOURCE[x.kind] || x.kind, x.country];
    });
    fill("logins", d.logins, function (x) {
      return [when(x.at), x.name, x.email, x.country];
    });
    fill("ratings", d.ratings || [], function (r) {
      var st = document.createElement("span");
      st.className = "stars stars-sm";
      st.style.setProperty("--rating", r.stars);
      var wrap = document.createElement("span");
      wrap.appendChild(st);
      wrap.appendChild(document.createTextNode(" " + r.stars));
      var del = confirmDelete("Delete this rating?", function () {
        return call("DELETE", "/api/admin/data?rating=" + encodeURIComponent(r.email));
      });
      return [when(r.at), r.name, r.email, wrap, del];
    });
    fill("comments", d.comments, function (c) {
      var del = confirmDelete("Delete this comment (and your reply)?", function () {
        return call("DELETE", "/api/admin/data?comment=" + encodeURIComponent(c.id));
      });
      return [when(c.at), c.name, c.email, c.text, replyCell(c), del];
    }, 3);
  }

  function linkBtn(label, danger) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "btn-link" + (danger ? " is-danger" : "");
    b.style.marginLeft = "0";
    b.style.marginRight = "10px";
    b.textContent = label;
    return b;
  }

  /* A Delete link that asks "<question> Yes / Cancel" in place first. */
  function confirmDelete(question, run) {
    var bar = document.createElement("span");
    function idle() {
      bar.textContent = "";
      var del = linkBtn("Delete", true);
      del.addEventListener("click", ask);
      bar.appendChild(del);
    }
    function ask() {
      bar.textContent = "";
      var q = document.createElement("span");
      q.textContent = question + " ";
      var yes = linkBtn("Yes, delete", true);
      var no = linkBtn("Cancel");
      no.addEventListener("click", idle);
      yes.addEventListener("click", function () {
        yes.disabled = no.disabled = true;
        run().then(load).catch(function (e) { idle(); fail(e); });
      });
      bar.appendChild(q); bar.appendChild(yes); bar.appendChild(no);
      no.focus();
    }
    idle();
    return bar;
  }

  /* Your reply to a comment: shown publicly under it as "NovaFile · Admin".
   * Only the reply can be written, edited or deleted here, never the comment text. */
  function replyCell(c) {
    var box = document.createElement("div");
    box.className = "reply-box";
    var has = !!(c.reply && c.reply.text);

    function view() {
      box.textContent = "";
      if (has) {
        var cur = document.createElement("div");
        cur.className = "reply-current";
        cur.textContent = c.reply.text + (c.reply.editedAt ? "  (edited)" : "");
        box.appendChild(cur);
      }
      var actions = document.createElement("div");
      var edit = linkBtn(has ? "Edit reply" : "Reply");
      edit.addEventListener("click", editor);
      actions.appendChild(edit);
      if (has) {
        actions.appendChild(confirmDelete("Delete your reply?", function () {
          return call("DELETE", "/api/admin/data?reply=" + encodeURIComponent(c.id));
        }));
      }
      box.appendChild(actions);
    }

    function editor() {
      box.textContent = "";
      var ta = document.createElement("textarea");
      ta.maxLength = 2000;
      ta.value = has ? c.reply.text : "";
      ta.placeholder = "Write your reply";
      var save = document.createElement("button");
      save.type = "button";
      save.className = "btn btn-primary btn-sm";
      save.textContent = has ? "Save changes" : "Post reply";
      var cancel = linkBtn("Cancel");
      save.addEventListener("click", function () {
        if (!ta.value.trim()) { ta.focus(); return; }
        save.disabled = true;
        call("POST", "/api/admin/data?reply=" + encodeURIComponent(c.id), { text: ta.value })
          .then(load).catch(function (e) { save.disabled = false; fail(e); });
      });
      cancel.addEventListener("click", view);
      box.appendChild(ta);
      var row = document.createElement("div");
      row.appendChild(save); row.appendChild(document.createTextNode(" ")); row.appendChild(cancel);
      box.appendChild(row);
      ta.focus();
    }

    view();
    return box;
  }

  function show(signedIn) {
    loginForm.hidden = signedIn;
    panel.hidden = !signedIn;
  }

  function fail(err) {
    if (err.status === 401) { setToken(null); show(false); msg("Session expired. Sign in again.", true); return; }
    alertBox(err.message);
  }
  function alertBox(text) {
    var n = document.querySelector("[data-n=users]");
    if (n) n.textContent = "— " + text;
  }

  function load() {
    return call("GET", "/api/admin/data").then(function (d) { show(true); render(d); loadUsage(); }).catch(fail);
  }

  loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = loginForm.querySelector("button");
    btn.disabled = true;
    msg("Signing in…");
    call("POST", "/api/admin/login", { password: loginForm.elements.password.value })
      .then(function (d) { setToken(d.token); loginForm.reset(); msg(""); return load(); })
      .catch(function (err) { msg(err.message, true); })
      .then(function () { btn.disabled = false; });
  });

  document.querySelector("[data-refresh]").addEventListener("click", load);
  document.querySelector("[data-logout]").addEventListener("click", function () {
    setToken(null); show(false);
  });

  if (token()) load(); else show(false);
})();
