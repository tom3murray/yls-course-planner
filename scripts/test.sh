#!/usr/bin/env bash
# Everything new code must pass before it goes live.  scripts/test.sh [part ...]   Without a part: all of them, one after the other.
# GitHub runs the parts side by side, on a machine each. A part that takes much over 4 minutes there should be divided; its name then
# goes here, and into "part" and "outputs" in site.yml and "part" in tests.yml. tests/unit/parts.test.mjs compares them.
# Run it in a clean clone: it swaps site/data/core.json for a moment.
set -euo pipefail
PARTS="unit catalog faults years browser"
[ $# -gt 0 ] || set -- $PARTS
node --version
npm install --no-audit --no-fund
frozen() { cp tests/fixtures/core.json site/data/core.json; } # the tests read a frozen copy of the course data
chaos() { for f in "$@"; do if [ -f "tests/chaos/$f.mjs" ]; then node "tests/chaos/$f.mjs"; fi; done; }
for part in "$@"; do
  echo "== $part"; frozen
  case "$part" in
    unit) npm test ;;
    catalog) chaos run ;;                # what happens when the catalog breaks
    faults) chaos machine mutations ;;   # Yale's yearly pages, the alert, the clock, the workflows, and 200 small changes to the catalog
    years) chaos years ;;                # ten years of semesters
    browser)                             # the offline copy; every page on the site as it will be published; a move to another web address
      command -v google-chrome || npx playwright install --with-deps chromium
      chaos offline; git checkout -q -- site/data/core.json
      timeout 4m node tests/smoke.mjs; timeout 4m node tests/chaos/move.mjs ;;
    *) echo "No part is called $part."; exit 1 ;;
  esac
done
git checkout -q -- site/data/core.json
