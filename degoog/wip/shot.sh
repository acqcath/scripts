#!/bin/sh
# A ⚑ report's picture of the screen (v236, NEXT task 36), for the reports chat: each report's `shots` entry has an
# encrypted ntfy.sh link (url) and its key (k). Gets the file, decrypts it (AES-256-GCM: iv 12 | data | tag 16; key
# base64url, server/09 shotSeal) and writes the PNG; then Read the PNG. Never commit it (searches stay out of the repo).
#   sh degoog/wip/shot.sh <url | file already fetched> <k> [out.png]
# ntfy.sh blocked in this shell (curl 403): fetch the url with WebFetch (the web-fetch agent saves the raw bytes to a
# file and names it), then run this with that file instead of the url. Links last 3 h after the report was sent.
src=$1; key=$2; out=${3:-/tmp/shot.png}
[ -n "$src" ] && [ -n "$key" ] || { echo "usage: sh shot.sh <url|file> <key> [out.png]"; exit 1; }
case "$src" in
  http*) tmp=$(mktemp); if ! curl -sfL -m 60 "$src" -o "$tmp"; then echo "fetch failed (ntfy.sh blocked here, or the link is older than 3 h): WebFetch $src, then: sh $0 <saved file> $key $out"; exit 2; fi; src=$tmp ;;
esac
node -e '
const c = require("crypto"), fs = require("fs"), [src, key, out] = process.argv.slice(1);
const b = fs.readFileSync(src), d = c.createDecipheriv("aes-256-gcm", Buffer.from(key, "base64url"), b.subarray(0, 12));
d.setAuthTag(b.subarray(b.length - 16));
const png = Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()]);
fs.writeFileSync(out, png);
console.log(`${out}: ${png.readUInt32BE(16)}x${png.readUInt32BE(20)} png, ${png.length} bytes`);
' "$src" "$key" "$out"
