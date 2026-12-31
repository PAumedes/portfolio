#!/usr/bin/env bash
# Installs a Playwright browser for CI: install-browser.sh [--only-shell] <browser>.
# Either part can stall on a mirror, for minutes, so each has a time limit and a second try.
set -euo pipefail

limit=${INSTALL_LIMIT:-3m}
browser=${!#}
playwright=node_modules/@playwright/test/cli.js

# As root, and with the limit inside sudo, so that it can stop apt too.
system_packages() {
  sudo timeout --kill-after=10s "$limit" "$(command -v node)" "$playwright" install-deps "$browser"
}
download() {
  timeout --kill-after=10s "$limit" npx playwright install "$@"
}

if ! system_packages; then
  echo '::warning::The system packages of the browser did not install: trying again'
  # apt may have been stopped halfway.
  sudo timeout --kill-after=10s "$limit" dpkg --configure -a
  system_packages
fi
if ! download "$@"; then
  echo '::warning::The browser did not download: trying again'
  download "$@"
fi
