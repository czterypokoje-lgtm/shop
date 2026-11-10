#!/bin/zsh
# Renders every clip, then makes the small web versions and posters for the page.
cd "${0:A:h}" || exit 1
export PATH="$PWD/.tools/bin:$PATH"
OUT=../prototype/videos
mkdir -p renders "$OUT"
node generate.mjs || exit 1
for dir in clips/*(/); do
  slug=${dir:t}
  echo "== $slug"
  (cd "$dir" && ../../node_modules/.bin/hyperframes render --quiet --fps 30 -o "../../renders/$slug.mp4") || exit 1
  ffmpeg -y -loglevel error -i "renders/$slug.mp4" -vf scale=720:-2 -c:v libx264 -crf 27 -preset slow -pix_fmt yuv420p -movflags +faststart -an "$OUT/$slug.mp4" || exit 1
  ffmpeg -y -loglevel error -ss 1.5 -i "renders/$slug.mp4" -frames:v 1 -vf scale=720:-2 -q:v 4 "$OUT/$slug.jpg" || exit 1
done
ls -la "$OUT"
du -sh "$OUT"
