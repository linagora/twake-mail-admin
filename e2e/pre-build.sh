#!/bin/bash
#
# Builds every docker image the e2e stacks need. Run it before `mvn test`, and again whenever
# the code under test changes: the suite drives the production image of the admin app, built
# from the working tree with the release Dockerfile.
#
#   ./pre-build.sh
#   ./pre-build.sh --skip-admin      # only the backend images, the admin image is up to date
#
set -euo pipefail

E2E_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$E2E_DIR/.." && pwd)"
ADMIN_IMAGE="${ADMIN_IMAGE:-twake-mail-admin-e2e}"
TMAIL_BACKEND_IMAGE="${TMAIL_BACKEND_IMAGE:-linagora/tmail-backend:distributed-1.0.24.2}"

if [ "${1:-}" != "--skip-admin" ]; then
  echo "==> Building the admin app image $ADMIN_IMAGE from $REPO_DIR"
  docker build --quiet -t "$ADMIN_IMAGE" -f "$REPO_DIR/Dockerfile" "$REPO_DIR"
fi

echo "==> Mail backend: $TMAIL_BACKEND_IMAGE"
# A local only image (jib dockerBuild) is kept as is
docker pull --quiet "$TMAIL_BACKEND_IMAGE" || docker image inspect "$TMAIL_BACKEND_IMAGE" >/dev/null

echo "==> Calendar backend images"
docker build --quiet --pull -f "$E2E_DIR/docker/Dockerfile.tcalendar" -t twake-admin-e2e-tcalendar "$E2E_DIR"
docker build --quiet --pull -f "$E2E_DIR/docker/Dockerfile.ldap" -t twake-admin-e2e-ldap "$E2E_DIR"
docker build --quiet --pull -f "$E2E_DIR/docker/Dockerfile.sabre" -t twake-admin-e2e-sabre "$E2E_DIR"

echo "==> Playwright chromium"
playwright() {
  (cd "$E2E_DIR" && mvn -q test-compile exec:java -Dexec.classpathScope=test \
    -Dexec.mainClass=com.microsoft.playwright.CLI -Dexec.args="$*")
}

# Copies the given browser directories out of the official Playwright image. Its failures are
# returned explicitly: called on the left of ||, it runs without set -e.
copy_browsers_from_image() {
  local version image dir
  version="$(sed -n 's:.*<playwright.version>\(.*\)</playwright.version>.*:\1:p' "$E2E_DIR/pom.xml")"
  image="mcr.microsoft.com/playwright/java:v$version-noble"
  echo "Copying from $image"
  docker pull --quiet "$image" || return 1
  container="$(docker create "$image")" || return 1
  for dir in "$@"; do
    echo "  $dir"
    # Staged: an interrupted copy must not pass for an installed browser. The leading dot hides it
    # from Playwright's cleanup. chmod: everything is world-writable in the image.
    staging="$(dirname "$dir")/.partial-$(basename "$dir")"
    rm -rf "$staging" \
      && docker cp "$container:/ms-playwright/$(basename "$dir")" "$staging" \
      && chmod -R go-w "$staging" \
      && rm -rf "$dir" && mv -T "$staging" "$dir" || return 1
  done
  cleanup_copy
  # Only pulled on a cache miss: not worth 5 GB on the agents
  docker image rm "$image" >/dev/null || true
}

container=""
staging=""
cleanup_copy() {
  [ -z "$container" ] || docker rm --force "$container" >/dev/null || true
  [ -z "$staging" ] || rm -rf "$staging" || true
  container=""
  staging=""
}
trap cleanup_copy EXIT

# Google's storage, which Playwright downloads chromium from, refuses the IP of the CI agents
# (geo-block): the browsers come from Microsoft's registry. The image only holds Linux ones.
if [ "$(uname -s)" = Linux ]; then
  # Maven reports its errors on stdout
  install_plan="$(playwright install --dry-run chromium)" || { echo "$install_plan" >&2; exit 1; }
  grep -q '^ *Install location: ' <<< "$install_plan" \
    || echo "WARNING: no install location in the output of playwright install --dry-run, did its format change?" >&2

  # The executors of an agent share the cache: locked until the end of the script
  browsers_dir="${PLAYWRIGHT_BROWSERS_PATH:-${XDG_CACHE_HOME:-$HOME/.cache}/ms-playwright}"
  mkdir -p "$browsers_dir"
  exec 9> "$browsers_dir/.pre-build.lock"
  flock 9

  missing=()
  while IFS= read -r dir; do
    # The marker Playwright itself goes by
    [ -e "$dir/INSTALLATION_COMPLETE" ] || missing+=("$dir")
  done < <(sed -n 's/^ *Install location: *//p' <<< "$install_plan")
  if [ "${#missing[@]}" -gt 0 ]; then
    copy_browsers_from_image "${missing[@]}" || { cleanup_copy; echo "Copy failed, falling back on the download"; }
  fi
fi
# Downloads nothing when the browsers are there
playwright install chromium

echo "==> All e2e images built"
