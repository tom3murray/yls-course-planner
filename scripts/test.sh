#!/usr/bin/env bash
# Everything new code must pass before it goes live.  scripts/test.sh [part ...]   Without a part: all of them, one after the other.
# GitHub runs the parts side by side, on a machine each. A part that takes much over 4 minutes there should be divided; its name then
# goes here, and into "part" and "outputs" in site.yml and "part" in tests.yml. tests/unit/parts.test.mjs compares them.
# Run it in a clean clone: it swaps two files of site/data for a moment.
set -euo pipefail
PARTS="unit catalog faults years browser pages1 pages2"
[ $# -gt 0 ] || set -- $PARTS
node --version
npm install --no-audit --no-fund
frozen() { cp tests/fixtures/core.json tests/fixtures/enrollment.json site/data/; } # the tests read a frozen copy of the course data
real() { git checkout -q -- site/data/core.json; git checkout -q -- site/data/enrollment.json 2> /dev/null || echo '{"v":1,"asOf":"2027-01-01","terms":{}}' > site/data/enrollment.json; } # the class sizes may have been taken down (docs/HANDOVER.md), and then the build writes this
chrome() { command -v google-chrome > /dev/null || npx playwright install --with-deps chromium; }
chaos() { for f in "$@"; do if [ -f "tests/chaos/$f.mjs" ]; then node "tests/chaos/$f.mjs"; fi; done; }
for part in "$@"; do
  echo "== $part"; frozen
  case "$part" in
    unit) npm test ;;
    catalog) chaos run ;;                # what happens when the catalog breaks
    faults) chaos machine mutations ;;   # Yale's yearly pages, the alert, the clock, the workflows, and 200 small changes to the catalog
    years) chaos years ;;                # ten years of semesters
    browser)                             # the offline copy; every page on the site as it will be published; a move to another web address
      chrome
      chaos offline; real
      timeout 4m node tests/smoke.mjs; timeout 4m node tests/chaos/move.mjs ;;
    pages1|pages2) chrome; timeout 12m node tests/e2e/run.mjs --half="${part#pages}" ;; # what a student does on the pages, in two halves
    *) echo "No part is called $part."; exit 1 ;;
  esac
done
real
