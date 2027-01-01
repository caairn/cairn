#!/usr/bin/env bash
# Puts the Windows download together: Cairn.exe, the built page and the text files.
# Build first: npm run build in app/, then Cairn.exe (docs/DEVELOPING.md).
# Usage: scripts/package.sh <Cairn.exe> <out-folder>
set -euo pipefail
exe=${1:?usage: scripts/package.sh <Cairn.exe> <out-folder>}
out=${2:?usage: scripts/package.sh <Cairn.exe> <out-folder>}
root=$(cd "$(dirname "$0")/.." && pwd)
[ -s "$root/app/dist/Cairn.html" ] || { echo "package: run npm run build in app/ first" >&2; exit 1; }

rm -rf "$out"
mkdir -p "$out/app"
cp "$exe" "$out/Cairn.exe"
cp "$root/app/dist/Cairn.html" "$out/app/"
cp "$root/app/fonts/OFL.txt" "$out/app/Font license.txt"
cp "$root"/app/dist/*.txt "$root/packaging/README.txt" "$out/"
sed 's/$/\r/' "$root/LICENSE" > "$out/License.txt"
