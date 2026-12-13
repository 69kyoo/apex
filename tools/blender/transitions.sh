#!/usr/bin/env bash
# Mind a 6 átmenet renderelése és webm/mp4 kódolása → assets/fx/
# Használat: bash tools/blender/transitions.sh
set -e
BL="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
TMP="${TMPDIR:-/tmp}/apex_tr"; OUT="assets/fx"; mkdir -p "$OUT"
for pair in "apex casino" "casino apex" "apex hall" "hall apex" "casino hall" "hall casino"; do
  set -- $pair
  "$BL" -b -P tools/blender/transition.py -- "$1" "$2" "$TMP/$1-$2" 1280 720 > /dev/null 2>&1
  ffmpeg -y -loglevel error -framerate 30 -i "$TMP/$1-$2/%04d.png" -c:v libvpx-vp9 -b:v 0 -crf 34 -row-mt 1 -pix_fmt yuv420p -an "$OUT/tr-$1-$2.webm"
  ffmpeg -y -loglevel error -framerate 30 -i "$TMP/$1-$2/%04d.png" -c:v libx264 -crf 24 -preset slow -pix_fmt yuv420p -movflags +faststart -an "$OUT/tr-$1-$2.mp4"
  echo "kész: $1 → $2"
done
