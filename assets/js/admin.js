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
    var box = document.querySelector("[data-stats]");
    box.textContent = "";
    stats.forEach(function (s) {
      var div = document.createElement("div");
      div.className = "admin-stat";
      var b = document.createElement("b"); b.textContent = String(s[0]);
      var sp = document.createElement("span"); sp.textContent = s[1];
      div.appendChild(b); div.appendChild(sp); box.appendChild(div);
    });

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
      var del = document.createElement("button");
      del.type = "button";
      del.className = "btn-link";
      del.textContent = "Delete";
      del.addEventListener("click", function () {
        del.disabled = true;
        call("DELETE", "/api/admin/data?rating=" + encodeURIComponent(r.email))
          .then(load).catch(fail);
      });
      return [when(r.at), r.name, r.email, wrap, del];
    });
    fill("comments", d.comments, function (c) {
      var del = document.createElement("button");
      del.type = "button";
      del.className = "btn-link";
      del.textContent = "Delete";
      del.addEventListener("click", function () {
        del.disabled = true;
        call("DELETE", "/api/admin/data?comment=" + encodeURIComponent(c.id))
          .then(load).catch(fail);
      });
      return [when(c.at), c.name, c.email, c.text, replyCell(c), del];
    }, 3);
  }

  /* Reply to a comment: shown publicly under it as "NovaFile · Admin". */
  function replyCell(c) {
    var box = document.createElement("div");
    box.className = "reply-box";
    var cur = document.createElement("div");
    cur.className = "reply-current";
    cur.textContent = c.reply && c.reply.text ? c.reply.text : "";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-link";
    btn.style.marginLeft = "0";
    btn.textContent = c.reply && c.reply.text ? "Edit reply" : "Reply";
    box.appendChild(cur);
    box.appendChild(btn);
    btn.addEventListener("click", function () {
      btn.hidden = true;
      var ta = document.createElement("textarea");
      ta.maxLength = 2000;
      ta.value = c.reply && c.reply.text ? c.reply.text : "";
      ta.placeholder = "Write your reply (leave empty and save to remove it)";
      var save = document.createElement("button");
      save.type = "button";
      save.className = "btn btn-primary";
      save.style.padding = "6px 14px";
      save.textContent = "Save reply";
      save.addEventListener("click", function () {
        save.disabled = true;
        call("POST", "/api/admin/data?reply=" + encodeURIComponent(c.id), { text: ta.value })
          .then(load).catch(fail);
      });
      box.appendChild(ta);
      box.appendChild(save);
      ta.focus();
    });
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
    return call("GET", "/api/admin/data").then(function (d) { show(true); render(d); }).catch(fail);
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
