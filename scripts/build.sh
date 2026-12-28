#!/usr/bin/env bash
# Builds a local image from the sources in this folder, to use in place of the official
# one in an existing compose file, then recreates the Portainer stack so it uses it.
# Nothing is pushed to a registry.
#
# Portainer settings come from .env in this folder: PORTAINER_TOKEN, PORTAINER_STACK_ID,
# PORTAINER_ENDPOINT_ID and, if not https://localhost:9443, PORTAINER_URL.
#
#   ./scripts/build.sh                  # tags tunarr:fillers
#   IMAGE=tunarr:test ./scripts/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] && . ./.env
: "${PORTAINER_TOKEN:?set it in .env: Portainer → My account → Access tokens}"
: "${PORTAINER_STACK_ID:?set it in .env: the id= in the address of the stack page}"
: "${PORTAINER_ENDPOINT_ID:?set it in .env: the number after #!/ in the address of the stack page}"
PORTAINER_URL="${PORTAINER_URL:-https://localhost:9443}"

# The token goes through stdin, so that it does not show in the process list.
# -k accepts Portainer's self-signed certificate.
portainer() {
  printf 'header = "X-API-Key: %s"\n' "$PORTAINER_TOKEN" |
    curl --config - -ksS --fail-with-body -o /dev/null -X POST \
      "$PORTAINER_URL/api/stacks/$PORTAINER_STACK_ID/$1?endpointId=$PORTAINER_ENDPOINT_ID"
}

image="${IMAGE:-tunarr:fillers}"
# Git is only used to label the build: a worktree mounted elsewhere may have none.
commit="$(git rev-parse --short HEAD 2>/dev/null || echo local)"
version="$(git describe --tags --always 2>/dev/null || echo local)"

# .dockerignore only skips the root node_modules, so the context is packed without any.
tar --create --exclude=node_modules --exclude=.git --exclude=.worktrees \
  --exclude=.turbo --exclude=.test-cache --exclude=.env --exclude=./server/bin . |
  sudo DOCKER_CONFIG=/tmp/docker-config DOCKER_BUILDKIT=1 docker build \
    --target full-stack \
    --build-arg tunarr_version="$version" \
    --build-arg tunarr_build="$commit" \
    --tag "$image" -

# A restart would keep the old container: stopping removes it, starting creates it anew.
portainer stop || echo "The stack did not stop; trying to start it anyway." >&2
if ! portainer start; then
  echo "Built $image, but the stack did not start. Check the values in .env and the stack in Portainer." >&2
  exit 1
fi
echo "Built $image and restarted the stack. The tunarr service must use this image."
