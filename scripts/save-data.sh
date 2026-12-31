#!/usr/bin/env bash
# Commits a checked data/ folder to main.  scripts/save-data.sh <folder>
# It never merges: each try starts from the newest main and lays the new files on top, so conflict markers cannot appear.
set -euo pipefail
new="$1"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
meaning() { jq -S 'del(.checkedAt, .parts)'; } # check times alone are published with the site, not committed
for try in 1 2 3 4 5; do
  git fetch -q origin main
  git reset -q --hard origin/main
  cp -r "$new/." data/
  changed=$(git status --porcelain -- data ':!data/raw/_status.json')
  [ "$(git show HEAD:data/raw/_status.json | meaning)" = "$(meaning < data/raw/_status.json)" ] || changed=status
  message="Update course data"
  if [ -z "$changed" ]; then
    # GitHub turns schedules off after 60 days without repository activity, so commit at least every 25 days.
    if [ $(( $(date +%s) - $(git log -1 --format=%ct) )) -lt $(( 25 * 86400 )) ]; then echo "No changes."; git checkout -q -- data; exit 0; fi
    message="Monthly heartbeat: course data checked, no changes"
  fi
  node scripts/build-data.mjs
  git add data site/data
  git commit -q -m "$message"
  if git push -q origin HEAD:main; then echo "Saved: $message"; exit 0; fi
  echo "main moved, trying again ($try)"; sleep $((try * 3))
done
echo "::error::Could not save the new data after 5 tries."; exit 1
