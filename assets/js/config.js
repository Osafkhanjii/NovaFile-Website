/* NovaFile site configuration — the single place to edit release info.
 *
 * downloadUrl: leave "" until the installer is published on a public URL.
 *   Example: "https://downloads.example.com/novafile/NovaFile-Setup-1.0.0.exe"
 *   While it is "", download buttons point to the Download page and the
 *   Download page shows a clearly labelled "not yet published" placeholder
 *   instead of a dead link.
 */
window.NOVA_CONFIG = {
  version: "1.8.0",
  /* The installer is shipped in website/downloads/, so the button works
   * out of the box on any host. To serve it from release hosting instead,
   * put an absolute URL here:
   *   "https://downloads.example.com/novafile/NovaFile-Setup-1.1.0.exe"
   * Leave "" to show the "not yet published" placeholder. */
  /* Served from the GitHub Release asset, so every download is counted by
   * GitHub (owner view: the Releases page, "N downloads" under the file).
   * The website/downloads/ copy exists only for the offline ZIP. */
  downloadUrl: "https://github.com/Osafkhanjii/NovaFile/releases/download/v1.8.0/NovaFile-Setup-1.8.0.exe",
  installerSize: "~2.5 MB",
  /* Backup downloads for networks whose firewall blocks GitHub's file
   * server (release-assets.githubusercontent.com) or plain .exe downloads.
   * Both are served by this website itself (downloads/ folder), so they
   * work wherever the site opens.  Update both files on every release. */
  mirrorUrl: "downloads/NovaFile-Setup-1.8.0.exe",
  zipUrl: "downloads/NovaFile-Setup-1.8.0.zip",
  zipSize: "~2.0 MB",
  /* SHA-256 of that exact file — shown on the Download page so users can
   * verify the installer before running it. Update on every release. */
  sha256: "cefb25b7c8bd6615c8868c2f470c9317281a4141a15c8efbb70c275c25313369"
};
