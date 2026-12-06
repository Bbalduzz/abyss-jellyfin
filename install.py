#!/usr/bin/env python3
"""Offline Abyss installation. POSIX only; no network, API credentials or service restarts."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import tempfile
import sys

SOURCE = Path(__file__).absolute().parent
ASSETS = ("abyss.css", "scripts/spotlight/spotlight.html",
          "scripts/spotlight/spotlight.css", "scripts/spotlight/spotlight.js",
          "scripts/spotlight/spotlight-loader.js")
NAME = "abyss-hardened"
STYLE = '<link rel="stylesheet" href="abyss-hardened/abyss.css" data-abyss-hardened>'
SCRIPT = '<script src="abyss-hardened/spotlight-loader.js" data-abyss-hardened></script>'

def digest(data):
    return hashlib.sha256(data).hexdigest()

def trusted_directory(path):
    path = Path(path)
    if not path.is_absolute() or ".." in path.parts:
        raise ValueError(f"Use an absolute physical path: {path}")
    for part in reversed((path, *path.parents)):
        info = part.lstat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid not in (0, os.geteuid()):
            raise ValueError(f"Untrusted directory or symlink: {part}")
        sticky_ancestor = part != path and info.st_uid == 0 and bool(info.st_mode & stat.S_ISVTX)
        if info.st_mode & 0o022 and not sticky_ancestor:
            raise ValueError(f"Group/world writable directory: {part}")
    return path

def regular(path):
    trusted_directory(path.parent)
    info = path.lstat()
    if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1
            or info.st_uid not in (0, os.geteuid()) or info.st_mode & 0o022):
        raise ValueError(f"Untrusted file, symlink, hardlink or permissions: {path}")
    return info

def read(path):
    regular(path)
    return path.read_bytes()

def absent(path):
    return not os.path.lexists(path)

def atomic(path, data, mode=0o644, owner=None):
    trusted_directory(path.parent)
    if not absent(path):
        regular(path)
    fd, tmp = tempfile.mkstemp(prefix=".abyss-tmp-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as out:
            out.write(data)
            if owner is not None:
                current = os.fstat(out.fileno())
                if (current.st_uid, current.st_gid) != tuple(owner):
                    os.fchown(out.fileno(), *owner)
            os.fchmod(out.fileno(), mode)
            out.flush()
            os.fsync(out.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.lexists(tmp):
            os.unlink(tmp)

def payload():
    trusted_directory(SOURCE)
    sums = {}
    for line in read(SOURCE / "SHA256SUMS").decode("ascii").splitlines():
        match = re.fullmatch(r"([0-9a-f]{64})  (.+)", line)
        if not match or match[2] in sums:
            raise ValueError("Invalid asset manifest")
        sums[match[2]] = match[1]
    if set(sums) != set(ASSETS):
        raise ValueError("Unexpected manifest entries")
    output = {}
    for rel in ASSETS:
        data = read(SOURCE / rel)
        if digest(data) != sums[rel]:
            raise ValueError(f"Integrity mismatch: {rel}")
        output[Path(rel).name] = data
    return output

def locations(web):
    web = trusted_directory(web)
    if web == web.parent:
        raise ValueError("Refusing filesystem root")
    return web / "index.html", web / NAME, web.parent / (".abyss-hardened-state-" + web.name)

def private_state(state):
    trusted_directory(state)
    info = state.lstat()
    if info.st_uid != os.geteuid() or stat.S_IMODE(info.st_mode) != 0o700:
        raise ValueError("Backup directory must belong to installer user and have mode 0700")

def patch(original):
    html = original.decode("utf-8")
    if re.search(r"data-abyss-(?:spotlight|hardened)|spotlight-loader\.js", html, re.I):
        raise ValueError("Existing Spotlight installation detected; remove it first")
    if len(re.findall(r"</head\s*>", html, re.I)) != 1 or len(re.findall(r"</body\s*>", html, re.I)) != 1:
        raise ValueError("Unexpected Jellyfin index structure")
    html = re.sub(r"</head\s*>", lambda m: STYLE + "\n" + m[0], html, count=1, flags=re.I)
    html = re.sub(r"</body\s*>", lambda m: SCRIPT + "\n" + m[0], html, count=1, flags=re.I)
    return html.encode("utf-8")

def restore(index, original, meta):
    if digest(read(index)) != meta["patched"]:
        raise ValueError("Index changed; refusing automatic restore")
    atomic(index, original, meta["mode"], (meta["uid"], meta["gid"]))

def install(web):
    index, assets, state = locations(web)
    info = regular(index)
    original = read(index)
    patched = patch(original)
    data = payload()
    if not absent(state) or not absent(assets):
        raise ValueError("Existing installation or interrupted transaction; inspect/uninstall first")
    state.mkdir(mode=0o700)
    private_state(state)
    meta = {"original": digest(original), "patched": digest(patched),
            "mode": stat.S_IMODE(info.st_mode), "uid": info.st_uid, "gid": info.st_gid,
            "assets": {name: digest(value) for name, value in data.items()}}
    # Save recovery material before touching the document root.
    atomic(state / "index.original", original, 0o600)
    atomic(state / "manifest.json", json.dumps(meta, sort_keys=True).encode(), 0o600)
    created = False
    try:
        assets.mkdir(mode=0o755)
        created = True
        os.chmod(assets, 0o755)
        for name, value in data.items():
            atomic(assets / name, value)
        if digest(read(index)) != meta["original"]:
            raise ValueError("Index changed during installation")
        atomic(index, patched, meta["mode"], (meta["uid"], meta["gid"]))
    except BaseException:
        # Keep recovery data if any rollback operation fails.
        if digest(read(index)) == meta["patched"]:
            restore(index, original, meta)
        if created:
            for name in data:
                p = assets / name
                if not absent(p) and digest(read(p)) == meta["assets"][name]:
                    p.unlink()
            assets.rmdir()
        (state / "manifest.json").unlink()
        (state / "index.original").unlink()
        state.rmdir()
        raise
    print(f"Installed. Backup: {state}. Restart Jellyfin manually if required.")

def uninstall(web):
    index, assets, state = locations(web)
    private_state(state)
    original = read(state / "index.original")
    meta = json.loads(read(state / "manifest.json"))
    if digest(original) != meta["original"] or set(meta["assets"]) != {Path(p).name for p in ASSETS}:
        raise ValueError("Backup integrity mismatch")
    current = digest(read(index))
    if current not in (meta["original"], meta["patched"]):
        raise ValueError("Jellyfin index changed (possibly an upgrade); no files modified")
    if not absent(assets):
        trusted_directory(assets)
        for path in assets.iterdir():
            if path.name not in meta["assets"] or digest(read(path)) != meta["assets"][path.name]:
                raise ValueError(f"Unexpected or modified asset: {path}")
    if current == meta["patched"]:
        restore(index, original, meta)
    if not absent(assets):
        for path in assets.iterdir():
            path.unlink()
        assets.rmdir()
    (state / "manifest.json").unlink()
    (state / "index.original").unlink()
    state.rmdir()
    print("Uninstalled. Original index restored; restart manually if required.")

def main():
    if os.name != "posix":
        raise ValueError("Windows installation is not supported by this hardened version")
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("verify", "install", "uninstall"))
    parser.add_argument("web", type=Path, nargs="?")
    args = parser.parse_args()
    if args.action == "verify":
        payload()
        print("All runtime asset hashes match.")
        return
    if args.web is None:
        parser.error("Provide the absolute Jellyfin web directory")
    {"install": install, "uninstall": uninstall}[args.action](args.web)

if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError) as exc:
        sys.exit(f"Abyss: {exc}")
