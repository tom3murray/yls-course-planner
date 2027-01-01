#!/usr/bin/env bash
# Everything new code must pass before it goes live. Run it in a clean clone: it swaps site/data/core.json for a moment.
set -euo pipefail
node --version
npm install --no-audit --no-fund
echo "== Unit tests, on a frozen copy of the course data"
cp tests/fixtures/core.json site/data/core.json
npm test
echo "== What happens when the catalog breaks"
node tests/chaos/run.mjs
node tests/chaos/offline.mjs
for f in machine mutations years; do if [ -f "tests/chaos/$f.mjs" ]; then node "tests/chaos/$f.mjs"; fi; done
echo "== Every page opens, in a browser, on the site as it will be published"
git checkout -q -- site/data/core.json
command -v google-chrome || npx playwright install --with-deps chromium
timeout 4m node tests/smoke.mjs
echo "== Saved plans follow the site to another web address"
timeout 4m node tests/chaos/move.mjs
