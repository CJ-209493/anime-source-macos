#!/bin/zsh
set -euo pipefail

ROOT="${0:A:h:h}"
CACHE="$ROOT/.cache/upstream"
RUNTIME="$ROOT/runtime"
SEARX_COMMIT="7b2199ecdf75a00981583fa2f392a785dfc4fcee"
RSSHUB_COMMIT="f06106e32b3d44187dcfb0ceddf1ac1279074b60"

if [[ "$(uname -s)" != "Darwin" || "$(uname -m)" != "arm64" ]]; then
  print -u2 "This build currently supports macOS Apple Silicon only."
  exit 1
fi

for command in git rsync python3 node npm corepack; do
  command -v "$command" >/dev/null || { print -u2 "Missing required command: $command"; exit 1; }
done

clone_commit() {
  local url="$1"
  local commit="$2"
  local destination="$3"
  if [[ ! -d "$destination/.git" ]]; then
    rm -rf "$destination"
    git init -q "$destination"
    git -C "$destination" remote add origin "$url"
  fi
  git -C "$destination" fetch --depth 1 origin "$commit"
  git -C "$destination" checkout -q --detach FETCH_HEAD
}

mkdir -p "$CACHE" "$RUNTIME"
clone_commit https://github.com/searxng/searxng.git "$SEARX_COMMIT" "$CACHE/searxng"
clone_commit https://github.com/DIYgod/RSSHub.git "$RSSHUB_COMMIT" "$CACHE/rsshub"

python3 -m venv "$CACHE/searx-venv"
"$CACHE/searx-venv/bin/pip" install -U pip setuptools wheel pyyaml msgspec typing-extensions pybind11
(
  cd "$CACHE/searxng"
  "$CACHE/searx-venv/bin/pip" install --use-pep517 --no-build-isolation -e .
)

PYTHON_HOME="$("$CACHE/searx-venv/bin/python" -c 'import sys; print(sys.base_prefix)')"
PYTHON_VERSION="$("$CACHE/searx-venv/bin/python" -c 'import sys; print(f"python{sys.version_info.major}.{sys.version_info.minor}")')"
PYTHON_LABEL="$("$CACHE/searx-venv/bin/python" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"

if [[ "$PYTHON_LABEL" != "3.13" ]]; then
  print -u2 "Python 3.13 is required; found Python $PYTHON_LABEL."
  exit 1
fi

mkdir -p "$RUNTIME/searxng" "$RUNTIME/python-3.13" "$RUNTIME/python-site"
rsync -a --delete --exclude='.git' --exclude='.venv' --exclude='tests' --exclude='docs' --exclude='node_modules' "$CACHE/searxng/" "$RUNTIME/searxng/"
rsync -a --delete "$PYTHON_HOME/" "$RUNTIME/python-3.13/"
rsync -a --delete "$CACHE/searx-venv/lib/$PYTHON_VERSION/site-packages/" "$RUNTIME/python-site/"
rm -f "$RUNTIME/python-3.13/lib/$PYTHON_VERSION/site-packages"

(
  cd "$CACHE/rsshub"
  corepack pnpm install --frozen-lockfile
  corepack pnpm build
)

rm -rf "$RUNTIME/rsshub"
mkdir -p "$RUNTIME/rsshub"
rsync -a "$CACHE/rsshub/dist" "$RUNTIME/rsshub/"
rsync -a "$CACHE/rsshub/node_modules" "$RUNTIME/rsshub/"
rsync -a "$CACHE/rsshub/patches" "$RUNTIME/rsshub/"
cp "$CACHE/rsshub/package.json" "$CACHE/rsshub/pnpm-lock.yaml" "$RUNTIME/rsshub/"
(
  cd "$RUNTIME/rsshub"
  corepack pnpm prune --prod
)

find "$RUNTIME" -type d -name '__pycache__' -prune -exec rm -rf {} +
find "$RUNTIME" -type f \( -name '*.pyc' -o -name '*.pyo' \) -delete

print "Runtime prepared with Python $PYTHON_LABEL."
du -sh "$RUNTIME"/*
