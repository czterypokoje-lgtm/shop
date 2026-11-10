#!/bin/zsh
# Renders the six advice videos in 16:9 and 9:16, plus a 1280x720 poster each.
#   ./render-advies.sh            all six
#   ./render-advies.sh video-5    only the clips whose name contains this
# Clips with a voice are levelled to -14 LUFS. Silent concepts go to renders-advies/concept/.
cd "${0:A:h}" || exit 1
export PATH="$PWD/.tools/bin:$PATH"
# Two-pass loudnorm: measure first, then apply linearly, so the result lands on -14 LUFS.
level() {
  local m=$(ffmpeg -hide_banner -nostats -i "$1" -af loudnorm=I=-14:TP=-1:LRA=11:print_format=json -f null - 2>&1 | tail -12)
  v() { echo "$m" | grep "\"$1\"" | sed -E 's/.*: "(.*)".*/\1/' }
  ffmpeg -y -loglevel error -i "$1" -c:v copy -af "loudnorm=I=-14:TP=-1:LRA=11:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true" -c:a aac -b:a 160k -movflags +faststart "$2"
}
node advies.mjs "$1" || exit 1
for dir in clips-advies/*${1}*(/); do
  name=${dir:t}
  slug=${name%-16x9}; slug=${slug%-9x16}
  if [[ -f "$dir/assets/vo-0.mp3" ]]; then out=renders-advies; else out=renders-advies/concept; fi
  mkdir -p "$out"
  echo "== $name -> $out"
  (cd "$dir" && ../../node_modules/.bin/hyperframes render --quiet --fps 30 -o "../../$out/$name.raw.mp4") || exit 1
  if [[ $out == renders-advies ]]; then
    level "$out/$name.raw.mp4" "$out/$name.mp4" || exit 1
    cp "srt/$slug.srt" "$out/$slug.srt"
  else
    ffmpeg -y -loglevel error -i "$out/$name.raw.mp4" -c copy -movflags +faststart "$out/$name.mp4" || exit 1
  fi
  rm "$out/$name.raw.mp4"
  [[ $name == *-16x9 ]] && ffmpeg -y -loglevel error -ss 2 -i "$out/$name.mp4" -frames:v 1 -vf scale=1280:720 -q:v 3 "$out/$slug-poster.jpg"
done
ls -la renders-advies renders-advies/concept 2>/dev/null
