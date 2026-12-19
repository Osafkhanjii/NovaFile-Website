/* Admin dashboard HTML. Served only by netlify/functions/admin-page.mjs
 * at the secret address; there is no public admin.html. */
export const ADMIN_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Admin — NovaFile</title>
  <meta name="robots" content="noindex, nofollow">
  <meta name="theme-color" content="#ffffff">
  <link rel="icon" href="/assets/img/favicon.ico" sizes="any">
  <link rel="stylesheet" href="/assets/css/style.css">
  <script>
    try { if (localStorage.getItem("nf-theme") === "dark") document.documentElement.setAttribute("data-theme", "dark"); } catch (e) {}
  </script>
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/">
        <img src="/assets/img/logo-64.png" alt="" width="28" height="28">
        NovaFile
      </a>
    </div>
  </header>

  <main id="main">
    <section>
      <div class="container">

        <!-- Sign-in: only the ADMIN_PASSWORD set on the server opens this page -->
        <form class="admin-login comment-form" data-admin-login>
          <p class="eyebrow">Admin</p>
          <label>Admin password
            <input name="password" type="password" autocomplete="current-password" required>
          </label>
          <div class="comment-actions">
            <button class="btn btn-primary" type="submit">Sign in</button>
            <span class="comment-msg" data-form-msg role="status"></span>
          </div>
        </form>

        <div data-admin-panel hidden>
          <div class="admin-bar">
            <h1 style="margin:0">Dashboard</h1>
            <div>
              <button class="btn btn-secondary" type="button" data-refresh>Refresh</button>
              <button class="btn btn-secondary" type="button" data-logout>Sign out</button>
            </div>
          </div>

          <div class="admin-stats" data-stats></div>

          <div class="admin-block">
            <h2>App users</h2>
            <p class="muted" data-usage-msg>Each copy of the app is counted once. Days are in UTC.</p>
            <div class="admin-stats" data-usage-stats></div>
            <div class="table-wrap"><table>
              <thead><tr><th>App version</th><th>Users</th></tr></thead>
              <tbody data-rows="appversions"></tbody>
            </table></div>
          </div>

          <div class="admin-block">
            <h2>Recent app users <span class="muted" data-n="appusers"></span></h2>
            <div class="table-wrap"><table>
              <thead><tr><th>Anonymous ID</th><th>First used</th><th>Last used</th><th>Days used</th><th>Version</th></tr></thead>
              <tbody data-rows="appusers"></tbody>
            </table></div>
          </div>

          <div class="admin-block">
            <h2>Users <span class="muted" data-n="users"></span></h2>
            <div class="table-wrap"><table>
              <thead><tr><th>Name</th><th>Email</th><th>First sign-in</th><th>Last sign-in</th><th>Sign-ins</th><th>Downloads</th></tr></thead>
              <tbody data-rows="users"></tbody>
            </table></div>
          </div>

          <div class="admin-block">
            <h2>Recent downloads <span class="muted" data-n="downloads"></span></h2>
            <div class="table-wrap"><table>
              <thead><tr><th>Time</th><th>User</th><th>Email</th><th>File</th><th>Source</th><th>Country</th></tr></thead>
              <tbody data-rows="downloads"></tbody>
            </table></div>
          </div>

          <div class="admin-block">
            <h2>Recent sign-ins <span class="muted" data-n="logins"></span></h2>
            <div class="table-wrap"><table>
              <thead><tr><th>Time</th><th>Name</th><th>Email</th><th>Country</th></tr></thead>
              <tbody data-rows="logins"></tbody>
            </table></div>
          </div>

          <div class="admin-block">
            <h2>Ratings <span class="muted" data-n="ratings"></span></h2>
            <div class="table-wrap"><table>
              <thead><tr><th>Time</th><th>Name</th><th>Email</th><th>Stars</th><th></th></tr></thead>
              <tbody data-rows="ratings"></tbody>
            </table></div>
          </div>

          <div class="admin-block">
            <h2>Comments <span class="muted" data-n="comments"></span></h2>
            <div class="table-wrap"><table>
              <thead><tr><th>Time</th><th>Name</th><th>Email</th><th>Comment</th><th>Your reply</th><th></th></tr></thead>
              <tbody data-rows="comments"></tbody>
            </table></div>
          </div>
        </div>

      </div>
    </section>
  </main>

  <script src="/assets/js/admin.js"></script>
</body>
</html>
`;
