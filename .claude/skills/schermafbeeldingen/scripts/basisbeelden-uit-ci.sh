#!/usr/bin/env bash
# Neemt gewijzigde en ontbrekende basisbeelden over uit het artefact van een mislukte CI-run.
set -euo pipefail
run="${1:?Gebruik: basisbeelden-uit-ci.sh <run-id>}"
cd "$(git rev-parse --show-toplevel)"
target=tests/visual/__screenshots__
repo=repos/muhammetacin/lms-platform
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

ids="$(gh api "$repo/actions/runs/$run/artifacts?per_page=100" --jq "[.artifacts[] | select((.name | startswith(\"visual-baselines-$run\")) and (.expired | not))] | group_by(.name)[] | max_by(.created_at) | .id")"
[ -n "$ids" ] || { echo "Geen (geldig) artefact visual-baselines-$run gevonden." >&2; exit 1; }
for id in $ids; do
  gh api "$repo/actions/artifacts/$id/zip" > "$tmp/beelden.zip"
  unzip -qo "$tmp/beelden.zip" -d "$tmp/uit"
done

# Nieuw: bestaat nog niet in de repo. Gewijzigd: Playwright bewaart het nieuwe beeld als <naam>-actual.png.
for file in "$tmp/uit/$target"/*.png; do
  [ -e "$file" ] && [ ! -e "$target/$(basename "$file")" ] && cp "$file" "$target/"
done
if [ -d "$tmp/uit/visual-test-results" ]; then
  find "$tmp/uit/visual-test-results" -name '*-actual.png' | while read -r file; do
    name="$(basename "$file" -actual.png).png"
    [ ! -e "$target/$name" ] || cp "$file" "$target/$name"
  done
fi
git status --short -- "$target"
