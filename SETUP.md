# Offline installation — experimental

## Requirements

- Linux/macOS, or a Linux container with Python 3 and Bash; Windows is not supported by this installer.
- A complete, independently reviewed source tree from a specific commit, not a standalone setup script.
- A stopped Jellyfin instance during changes, and trusted local directories owned by root or the installing user. Do not run scripts from untrusted or service-writable locations. Do not use a remote shell pipeline.
- Write access to the actual Jellyfin web directory and its parent. The installer does not elevate privileges. If an administrator must run it, stage the reviewed source in an administrator-controlled directory first (including its ancestors and files).

If upgrading from upstream Abyss, remove its Spotlight injection and old external custom CSS from Jellyfin first using the original documented manual removal procedure, and take your own backup. The new installer deliberately does not import or restore arbitrary legacy .bak files. Do not mix the two installers.

## Verify and install

Run from the root of the reviewed source tree:

```sh
bash setup.sh verify
bash setup.sh install /usr/share/jellyfin/web
```

Replace the example with the absolute **physical** web directory containing Jellyfin's index.html (not a symlink). On macOS, use the actual versioned path if Homebrew's stable path is a symlink. The installer rejects symlinks, hardlinks, and unsafe ownership/permissions rather than silently relaxing them.

The installer copies the five verified local assets into `web/abyss-hardened/` and adds a local stylesheet and loader to index.html. It does not change Jellyfin branding or account preferences. Select Dark for the client and dashboard before installing, and arrange home sections as desired. Remove any older Abyss CDN import manually; leave unrelated custom CSS unchanged.

A private recovery directory named `.abyss-hardened-state-<web-directory-name>` is created in the web directory's parent, outside the document root. Keep it until uninstall. It contains the original index, hashes and metadata. Start Jellyfin manually, then refresh the browser.

## Uninstall

Stop Jellyfin, then use the same installer account:

```sh
bash setup.sh uninstall /usr/share/jellyfin/web
```

The installer checks the backup and current index and only removes files belonging to this install. If Jellyfin has upgraded or files were changed, it refuses to overwrite the new index; inspect the differences and recover manually. An interrupted install may require manual recovery using the private backup. Do not blindly restore an old index over a newer Jellyfin version.

## Containers

Use an isolated test container with Python 3 and Bash available. Mount or copy the reviewed source into a trusted location and run the same offline command against the container's physical web directory (often /jellyfin/jellyfin-web). Keep recovery data outside the document root. Container upgrades can replace the web assets; do not auto-reapply without checking compatibility. The old network-based init script is intentionally disabled.

## CSS-only alternative

For no additional JavaScript, copy the contents of the reviewed local abyss.css into Jellyfin's Custom CSS field. Do not add a remote import. This mode does not include Spotlight. Remove the CSS manually when no longer needed.

## Verification

Run the security tests and inspect the browser Network panel on a clean Jellyfin session; filter for the installed theme files and confirm that all Spotlight requests target the current Jellyfin origin. Jellyfin itself, plugins, metadata providers or existing custom CSS may independently make network requests. This fork cannot control them.

To update, manually review a new commit, uninstall the old theme while its index still matches, verify the new source, and install it. No automatic check or download is provided.
