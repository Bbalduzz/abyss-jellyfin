# Security policy and threat model

This experimental fork reduces avoidable attack surface; it does not certify Jellyfin or the host as secure.

## Boundaries

- Installer: local filesystem only, no API credentials, no network and no automatic privilege escalation. The operator must trust the reviewed installer itself and the source tree. SHA256SUMS detects modified assets relative to the manifest; it is not a signature or proof of authenticity.
- Runtime: the installed stylesheet and Spotlight are local. Spotlight reads the current server's session and needs its token for same-origin read-only Jellyfin API requests; redirects are rejected. Only the media endpoints used by Spotlight are allowed, and a session change invalidates cached artwork and aborts active requests. The loader accepts messages only from the current frame and origin and accepts only same-origin blob artwork URLs.
- Spotlight CSP blocks external connections, scripts, fonts and other resources by default, with same-origin resources and blob images permitted. Inline styles remain necessary for animations. The policy applies only to the Spotlight document, not the parent Jellyfin application. Same-origin JavaScript is privileged; CSP is defense in depth, not isolation from hostile code.
- Filesystem: trusted directory ownership and modes, refusal of symlinks/hardlinks, atomic replacement of index, private backups, and fail-closed behavior on unexpected modifications. These checks assume trusted owners and no concurrent privileged writer. Stop the service and do not install into a tree writable by an untrusted process. Crash recovery and full platform testing are not yet certified.
- No automatic update checks means security updates must be tracked and applied manually.

## Reporting

Open an issue for non-sensitive bugs. For a vulnerability involving credentials, tokens or private data, use GitHub's private vulnerability reporting if enabled or contact the maintainer privately. Do not post secrets, live tokens or personal media information in public issues.

See SETUP.md for safe installation and rollback. The original MIT license is retained.
