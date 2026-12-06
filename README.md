# Abyss Hardened for Jellyfin

Experimental privacy-focused fork of [Abyss by AumGupta](https://github.com/AumGupta/abyss-jellyfin), distributed under the original [MIT license](LICENSE).

This branch preserves the theme and Spotlight design while removing automatic external requests from the installed theme. System fonts and Jellyfin's bundled icon styles replace remote fonts. Spotlight continues to use the current user's Jellyfin session for read-only media queries.

## Status

**Development / review only. Not a production release.** Real Jellyfin browser, version and platform compatibility still need verification.

- No automatic update checks, CDN imports or external fonts in the installed assets.
- No network, administrative password, API token, sudo invocation or automatic restart in the installer.
- Local SHA-256 asset verification, private backup outside the document root, and conservative rollback.
- Windows and legacy Docker/Spotlight installers are disabled until safe equivalents can be tested.
- This is not a security sandbox for arbitrary JavaScript. Spotlight runs with the same origin as Jellyfin.

Read [SETUP.md](SETUP.md) before installation and [SECURITY.md](SECURITY.md) for the threat model.

## Development

Run `npm test` with Node.js and Python 3 installed on POSIX. No npm dependencies are required. Tests do not install anything into a real Jellyfin instance. Review the exact source commit before granting filesystem write access.

Upstream attribution and copyright remain in LICENSE. This fork is independent of the original project.
