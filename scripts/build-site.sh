#!/usr/bin/env bash
# Builds the public website into a folder: the landing page in site/, the app itself at app/, and the terms and
# sources as text. The Download buttons go to the latest GitHub Release; its zip is copied for older direct links.
# Usage: scripts/build-site.sh <out-folder> <Cairn-Windows.zip> [site-url]   (after npm run build in app/)
set -euo pipefail
usage="usage: scripts/build-site.sh <out-folder> <Cairn-Windows.zip> [site-url]"
out=${1:?$usage}
zip=${2:?$usage}
url=${3:-https://caairn.github.io/cairn/}
url=${url%/}/
root=$(cd "$(dirname "$0")/.." && pwd)
[ -s "$root/app/dist/Cairn.html" ] || { echo "build-site: run npm run build in app/ first" >&2; exit 1; }
[ -s "$zip" ] || { echo "build-site: no Windows zip at $zip" >&2; exit 1; }

rm -rf "$out"
mkdir -p "$out/app"
cp -R "$root/site/." "$root/app/fonts" "$out/"
cp "$root/app/dist/Cairn.html" "$out/app/index.html"
cp "$zip" "$out/Cairn-Windows.zip"
cp "$root/app/dist/Sources and limits.txt" "$out/sources-and-limits.txt"
cp "$root/app/dist/Terms of use.txt" "$out/terms-of-use.txt"

# A clip keeps its name when it's filmed again, so its address carries a mark of what's in the folder. Without it, browsers go on showing the clip they saved.
clips=$(cat "$out"/clips/* | sha256sum | cut -c1-10)
sed -i -E -e "s|\{\{SITE_URL\}\}|$url|g" -e "s#(clips/[^\"\`]+\.(webp|mp4))#\1?v=$clips#g" "$out/index.html"
[ "$(grep -o "?v=$clips" "$out/index.html" | wc -l)" = 13 ] || { echo "build-site: not every clip's address is marked" >&2; exit 1; }
if grep -q '{{' "$out/index.html"; then echo "build-site: unfilled placeholder in index.html" >&2; exit 1; fi
echo "Built $out for $url"
