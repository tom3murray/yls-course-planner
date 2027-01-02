#!/usr/bin/env bash
# Commits a checked data/ folder to main (or $GITHUB_REF_NAME).  scripts/save-data.sh <folder> <commit the reading started from>
# It never merges: each try starts from the newest main and lays the new files on top, so conflict markers cannot appear.
# Only files that the reading changed are saved. If somebody changed one of them on main meanwhile, or a newer reading was saved, this
# one is dropped: the next reading starts from there. degree-rules.json belongs to people: no reading ever writes it.
set -euo pipefail
new="$1"; base="$2"; main="${GITHUB_REF_NAME:-main}"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
meaning() { jq -S 'del(.checkedAt, .parts)'; } # check times alone are published with the site, not committed
git fetch -q --depth 1 origin "$base"
read_changed() { (cd "$new" && find . -type f ! -name degree-rules.json -printf "%P\n") | sort | while read -r f; do git show "$base:data/$f" 2>/dev/null | cmp -s - "$new/$f" || echo "$f"; done; }
mapfile -t files < <(read_changed)
for try in 1 2 3 4 5; do
  git fetch -q origin "$main"
  git reset -q --hard FETCH_HEAD
  for f in "${files[@]}"; do
    if ! git diff --quiet "$base" HEAD -- "data/$f"; then echo "::warning::data/$f changed on $main during this reading, so the reading is not saved."; exit 0; fi
    mkdir -p "$(dirname "data/$f")"; cp "$new/$f" "data/$f"
  done
  git add -N data # so that a new file counts
  # The catalog stamps about 180 classes anew every hour. Without a word changed that is no news, and would be thousands of commits a year.
  changed=""; [ "$(git diff -I'^ *"updated": ' -- data ':!data/raw/_status.json' | wc -c)" = 0 ] || changed=data
  [ "$(git show HEAD:data/raw/_status.json | meaning)" = "$(meaning < data/raw/_status.json)" ] || changed=status
  message="Update course data"
  if [ -z "$changed" ]; then
    # GitHub turns schedules off after 60 days without repository activity, so commit at least every 25 days.
    if [ $(( $(date +%s) - $(git log -1 --format=%ct) )) -lt $(( 25 * 86400 )) ]; then echo "No changes."; git checkout -q -- data; exit 0; fi
    message="Monthly heartbeat: course data checked, no changes"
  fi
  # Code on main that failed its tests must not hold back the data. The site builds its own copy from it anyway.
  node scripts/build-data.mjs || { echo "::warning::site/data was not rebuilt."; git checkout -q -- site/data; }
  git add data site/data
  git commit -q --allow-empty -m "$message" # a heartbeat may have nothing to say
  if git push -q origin "HEAD:$main"; then echo "Saved: $message"; exit 0; fi
  echo "$main moved, trying again ($try)"; sleep $((try * 3))
done
echo "::error::Could not save the new data after 5 tries."; exit 1
