# NovaFile — Official Website

The official website for **NovaFile**, a file manager for Windows
written from scratch in C.

Plain static HTML/CSS/JS — no build step, no frameworks, no
dependencies.

## Contents

| Path | Purpose |
|---|---|
| `index.html` | Home — hero, feature overview, download callout |
| `features.html` | Full feature list of the current release |
| `download.html` | Download page — installer, requirements, install steps |
| `guide.html` | Documentation — first steps + keyboard shortcuts |
| `about.html` | About NovaFile + tech stack |
| `changelog.html` | Release history |
| `assets/` | Stylesheet, scripts, logo/icon/screenshot |
| `downloads/` | The release installer served by the Download page |
| `robots.txt` | Crawler rules |

## Run locally

Serve the folder with any static web server, e.g.:

```
python -m http.server 8099
```

then open `http://localhost:8099`.

## Configure a release

Everything version-specific lives in one place —
`assets/js/config.js`:

```js
window.NOVA_CONFIG = {
  version: "1.0.0",
  downloadUrl: "downloads/NovaFile-Setup-1.0.0.exe",  // "" = show placeholder
  installerSize: "~2.6 MB"
};
```

Every page reads these values (version labels, download buttons).
The home page hero shows the NovaFile logo (`assets/img/logo-hero.*`).
Feature pages show looping demo clips from `assets/video/features/`.

## Copyright

Copyright (c) 2026 NovaFile. **All rights reserved.**

This repository is published for viewing only. No license is granted
to use, copy, modify, merge, publish, distribute, sublicense, or sell
the code, assets, or installer. See `LICENSE`.

## Hosting on Netlify (comments, sign-in, admin)

The site runs on Netlify so it can use serverless functions
(`netlify/functions/`) and Netlify Blobs storage. No external database is needed.

- **Comments** (Download page): visitors sign in with Google (Google Identity
  Services). The server verifies the Google ID token, so only real, verified
  Google accounts can comment. Only the name is shown publicly.
- **Download tracking**: every click on a download button is recorded.
  Signed-in visitors are recorded by name and email; others count as anonymous.
- **App usage count**: the app sends a random ID and its version once a day to
  `/api/usage`. One record per ID, so nobody is counted twice. The dashboard
  shows total, new and active users and the versions in use.
- **Admin dashboard**: served by a function at a secret address (only its SHA-256 is in the code; `/admin` is a 404). The owner keeps the address and password in the git-ignored `ADMIN-ACCESS.txt`. It shows the download
  totals, users, sign-ins and comments, and comments can be deleted there.
  The public pages no longer show any download count.

Set these two environment variables in Netlify
(Site configuration > Environment variables) before the first deploy:

| Variable | Value |
|---|---|
| `ADMIN_PASSWORD` | Optional. Overrides the built-in admin password (only its scrypt hash is in the code). |
| `GOOGLE_CLIENT_ID` | Optional. Overrides the built-in OAuth Web client ID (Google Cloud project "NovaFile Website"). Its authorized JavaScript origins must include the site URL. |

Local test: put the variables in a `.env` file (git-ignored), run
`npm install`, then `netlify dev`.

The key that signs sign-in tokens is generated automatically on first use and
kept in Netlify Blobs (`meta/session-secret`); `SESSION_SECRET` overrides it.
