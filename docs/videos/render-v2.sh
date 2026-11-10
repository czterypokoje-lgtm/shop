#!/bin/zsh
# Renders the animated videos (sleutelcode.mjs and films.mjs) in 16:9 and 9:16, levelled to -14 LUFS, with srt and poster.
cd "${0:A:h}" || exit 1
export PATH="$PWD/.tools/bin:$PATH"
level() {
  local m=$(ffmpeg -hide_banner -nostats -i "$1" -af loudnorm=I=-14:TP=-1:LRA=11:print_format=json -f null - 2>&1 | tail -12)
  v() { echo "$m" | grep "\"$1\"" | sed -E 's/.*: "(.*)".*/\1/' }
  ffmpeg -y -loglevel error -i "$1" -c:v copy -af "loudnorm=I=-14:TP=-1:LRA=11:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true" -c:a aac -b:a 160k -movflags +faststart "$2"
}
node sleutelcode.mjs || exit 1
node films.mjs || exit 1
mkdir -p renders-v2
# ./render-v2.sh video-3 renders only the clips whose name contains that
for dir in clips-v2/*${1}*(/); do
  name=${dir:t}; slug=${name%-16x9}; slug=${slug%-9x16}
  echo "== $name"
  (cd "$dir" && ../../node_modules/.bin/hyperframes render --quiet --fps 30 -o "../../renders-v2/$name.raw.mp4") || exit 1
  level "renders-v2/$name.raw.mp4" "renders-v2/$name.mp4" || exit 1
  rm "renders-v2/$name.raw.mp4"
  cp "srt/$slug.srt" "renders-v2/$slug.srt"
  [[ $name == *-16x9 ]] && ffmpeg -y -loglevel error -ss 9 -i "renders-v2/$name.mp4" -frames:v 1 -vf scale=1280:720 -q:v 3 "renders-v2/$slug-poster.jpg"
done
ls -la renders-v2
