#!/bin/sh
set -eu
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
clang --target=wasm32 -Oz -nostdlib -fno-builtin -c pdf.c -o "$tmp"
LINKER=${WASM_LD:-wasm-ld}
"$LINKER" --no-entry --export-all --export-memory "$tmp" -o dist/pdf.wasm
echo "const pdfWasm='$(base64 -w0 dist/pdf.wasm)';" > dist/engine.js
