#!/usr/bin/env bash
# Installs a Playwright browser for CI: install-browser.sh [--only-shell] <browser>.
# Either part can stall on a slow mirror, for minutes, so each has a time limit and a second,
# longer try. A normal install takes well under a minute. For a runner that is thrown away after.
set -euo pipefail

first=${INSTALL_FIRST_LIMIT:-75s}
second=${INSTALL_SECOND_LIMIT:-180s}
browser=${!#}
playwright=node_modules/@playwright/test/cli.js

# As root, and with the limit inside sudo, so that it can stop apt too.
limited() {
  sudo timeout --kill-after=10s "$@"
}
system_packages() {
  limited "$1" "$(command -v node)" "$playwright" install-deps "$browser"
}
download() {
  timeout --kill-after=10s "$@"
}

echo 'DPkg::Lock::Timeout "60";' | sudo tee /etc/apt/apt.conf.d/99-ci-wait-for-lock >/dev/null

if ! system_packages "$first"; then
  echo '::warning::The system packages of the browser did not install: trying again'
  # dpkg runs in a session of its own, which the limit does not reach: end what is left, so that
  # no lock is held, and finish what was stopped halfway. The second try says if that was not enough.
  sudo pkill -KILL -x 'apt|apt-get|dpkg' || true
  limited "$second" dpkg --configure -a || true
  limited "$second" apt-get install -y --fix-broken || true
  system_packages "$second"
fi
if ! download "$first" npx playwright install "$@"; then
  echo '::warning::The browser did not download: trying again'
  download "$second" npx playwright install "$@"
fi
