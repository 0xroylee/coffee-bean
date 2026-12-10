#!/bin/sh
set -eu
if [ "$#" -ne 1 ]; then
    echo "Usage: sh package-runtime.sh /absolute/path/coffee-bean-node.tar.gz" >&2
    exit 2
fi
case "$1" in
    /*) output=$1 ;;
    *) echo "Use an absolute archive path." >&2; exit 2 ;;
esac
pkg=$(CDPATH='' cd "$(dirname "$0")/.." && pwd -P)
repo=$(git -C "$pkg" rev-parse --show-toplevel)
revision=$(git -C "$repo" rev-parse HEAD)
if ! git -C "$repo" diff --quiet "$revision" --; then
    echo "Build the release package from a clean revision." >&2
    exit 1
fi

cd "$pkg"
sh scripts/build-runtime.sh
bundles=$(sed '1d' .node-runtime)
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
release="$scratch/coffee-bean"
mkdir "$release"
git -C "$repo" archive "$revision" > "$scratch/source.tar"
tar -xf "$scratch/source.tar" -C "$release"
for bundle in $bundles; do
    path="$release/automation/coffee-bean/$bundle"
    mkdir -p "$(dirname "$path")"
    cp "$bundle" "$path"
done
cp .node-runtime "$release/automation/coffee-bean/.node-runtime"
tar -czf "$output" -C "$scratch" coffee-bean
