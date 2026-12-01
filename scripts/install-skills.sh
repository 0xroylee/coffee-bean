#!/bin/sh
set -eu
target=${1:-all}
case "$target" in codex|claude|all) ;; *) echo "Usage: $0 [codex|claude|all]" >&2; exit 2 ;; esac
[ "$#" -le 1 ] || { echo "Expected at most one host" >&2; exit 2; }
repo=$(CDPATH='' cd "$(dirname "$0")/.." && pwd -P)
conflicts=0

link_entry() {
    source_path=$1
    dest=$2
    if [ -e "$dest" ] || [ -L "$dest" ]; then
        if [ "$dest" -ef "$source_path" ]; then
            echo "Linked: $dest"
        elif diff -qr "$source_path" "$dest" >/dev/null 2>&1; then
            echo "Existing identical copy (updated separately): $dest"
        else
            echo "Conflict, existing entry preserved: $dest" >&2
            conflicts=1
        fi
    else
        ln -s "$source_path" "$dest"
        echo "Installed: $dest"
    fi
}

for host in codex claude; do
    [ "$target" = all ] || [ "$target" = "$host" ] || continue
    case "$host" in
        codex) dest_root=${CODEX_HOME:-"$HOME/.codex"} ;;
        claude) dest_root=${CLAUDE_CONFIG_DIR:-"$HOME/.claude"} ;;
    esac
    mkdir -p "$dest_root/skills" "$dest_root/agents"
    for src in "$repo"/skills/*; do
        [ -f "$src/SKILL.md" ] && link_entry "$src" "$dest_root/skills/${src##*/}"
    done
    for src in "$repo/agents/$host/"*; do
        [ -f "$src" ] && link_entry "$src" "$dest_root/agents/${src##*/}"
    done
done
exit "$conflicts"
