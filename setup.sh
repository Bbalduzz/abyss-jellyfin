#!/usr/bin/env bash
set -euo pipefail
# No network, credentials, privilege escalation or automatic restart.
here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
exec python3 -I "$here/install.py" "$@"
