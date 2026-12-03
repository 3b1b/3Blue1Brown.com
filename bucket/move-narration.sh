# move recorded lesson audio committed to repo (see app/pages/lessons/narration/generate.ts) into local bucket folder,
# at same path as lesson's other bucket files. site plays a lesson's audio from repo if there, else from bucket.
for mp3 in ../app/pages/lessons/20*/*/narration.mp3; do
  [ -e "$mp3" ] || continue
  dest="./lessons/${mp3#../app/pages/lessons/}"
  mkdir -p "$(dirname "$dest")"
  mv "$mp3" "$dest"
  echo "$dest"
done
