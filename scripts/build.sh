#!/usr/bin/env bash
# Builds a local image from the sources in this folder, to use in place of the official
# one in an existing compose file. Nothing is pushed to a registry.
#
#   ./scripts/build.sh                  # tags tunarr:fillers
#   IMAGE=tunarr:test ./scripts/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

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

echo "Built $image. Set it as the image of the tunarr service, then start the stack."
