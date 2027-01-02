// What the workflows cannot do without. A line that gets lost here breaks nothing that anybody sees: the site only stops updating, or nobody is told.
// If you changed one of these on purpose, change it here too. The times of the schedules may be any.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const at = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8').replace(/^\s*#.*\n/gm, ''); // a line that is only a comment does nothing
const jobs = (y) => Object.fromEntries(y.slice(y.indexOf('\njobs:\n') + 7).split(/^(?=  [a-z-]+:\n)/m).map((x) => [x.match(/^  ([a-z-]+):/)[1], x])), top = (y) => y.slice(0, y.indexOf('\njobs:\n'));
const holds = (text, where, lines) => { for (const l of lines) assert.ok(l instanceof RegExp ? l.test(text) : text.includes(l), `${where} lost: ${l}`); };
const CRON = /^  schedule:\n    - cron: '[\d*/,-]+ [\d*/,-]+ \* \* \*'/m, ONCE = "if: github.event_name == 'schedule' || github.ref_name == github.event.repository.default_branch";
const NEEDS = {
  site: {
    top: ['name: Update and publish\n', /^on:$/m, CRON, /^  push: \{ branches: \[main\] \}/m, /^  workflow_dispatch:\n    inputs:\n      accept: .*default: false/m, /^permissions: \{\}/m, 'concurrency: { group: site, cancel-in-progress: false }', "SITE_URL: ${{ vars.SITE_URL || format("],
    pick: [ONCE, 'contents: read', '+refs/tags/tested:refs/tags/tested', 'git diff --quiet "$tested" "$main"', "':!data' ':!site/data/core.json'", 'echo "new=yes"'],
    parts: ['if: needs.pick.outputs.new', 'fail-fast: false', 'continue-on-error: true', 'bash scripts/test.sh "$PART" && echo "$PART=passed"'],
    test: ['needs: [pick, parts]', "if: ${{ !cancelled() && needs.pick.result == 'success' }}", 'elif passed; then', 'code=$TESTED', 'failed=yes', '!= push ] && [ -n "$TESTED" ]'],
    read: ['needs: test', 'if: ${{ !cancelled() && needs.test.outputs.code }}', 'timeout 13m node scraper/scrape.mjs $ACCEPT ||', 'timeout 3m node scraper/yearly.mjs ||', 'npm install', "if: always()\n        with: { name: outcome,", 'with: { name: reading,'],
    build: ['needs: [test, read]', "if: ${{ !cancelled() && needs.read.result == 'success' }}", 'actions: read', 'node scripts/build-data.mjs &&', 'node tests/data-integrity.mjs; }', 'if ! publish; then', 'cp -r data site "$out/"', 'node scripts/address.mjs', "with: { path: '${{ runner.temp }}/out/site' }", 'with: { name: catalog,', "if: always()\n        with: { name: outcome-checked,"],
    deploy: ['needs: build', "if: ${{ !cancelled() && needs.build.result == 'success' }}", 'pages: write, id-token: write', 'name: github-pages', 'actions/deploy-pages@'],
    save: ['needs: [test, build]', "if: ${{ !cancelled() && needs.build.result == 'success' }}", 'contents: write, actions: read', 'if: needs.test.outputs.passed && github.run_attempt == 1', 'git/refs/tags/tested', "if: always()\n        run:", 'bash "$RUNNER_TEMP/save-data.sh"'],
    report: ['needs: [pick, test, read, build, deploy, save]', "if: ${{ !cancelled() && needs.pick.result != 'skipped' }}", 'issues: write, actions: write', 'MAINTAINERS: ${{ vars.MAINTAINERS }}', "TESTS: ${{ needs.test.outputs.failed && 'failure' || '' }}", 'READ: ${{ needs.read.result }}', 'SAVE: ${{ needs.save.result }}', 'DEPLOY: ${{ needs.deploy.result }}', 'node scripts/alert.mjs', 'if: always()', 'bash scripts/keep-clock.sh'],
  },
  clock: {
    top: ['name: Clock\n', /^on:$/m, CRON, /^  workflow_dispatch:/m, /^permissions: \{\}/m],
    due: [ONCE, 'contents: read, actions: write, issues: read', '-b tested "$url"', 'wait=100 ;; *) wait=220', 'bash scripts/start-if-due.sh "$wait"', 'bash scripts/keep-clock.sh', 'outputs: { at:'],
    again: ['needs: due', "if: ${{ !cancelled() && needs.due.result != 'skipped' && github.event_name == 'workflow_dispatch' }}", 'environment: { name: timer, deployment: false }', 'contents: read, actions: write', 'if [ "$waited" -lt 10 ]; then', 'bash code/scripts/keep-clock.sh "$GITHUB_RUN_ID"'],
  },
  health: {
    top: ['name: Self-check\n', /^on:$/m, CRON, /^  workflow_dispatch:\n    inputs:\n      test: .*default: false/m, /^permissions: \{\}/m],
    live: ['contents: read, issues: write', 'MAINTAINERS: ${{ vars.MAINTAINERS }}', 'SITE_URL: ${{ vars.SITE_URL }}', "LOOK_AT_LINKS: 'yes'", "WHAT: ${{ inputs.test && '--test' || '--health' }}", '-b tested "$url"', '|| { echo "::error::', 'node scripts/alert.mjs "$WHAT"'],
    'keep-going': ['contents: read, actions: write, issues: read', 'for f in clock.yml site.yml health.yml; do', 'disabled_inactivity ]; then gh api -X PUT "$at/enable"', 'bash scripts/start-if-due.sh 360', 'bash scripts/keep-clock.sh'],
  },
};
for (const [f, parts] of Object.entries(NEEDS)) test(`${f}.yml still has every line that the updates and the alarm need`, () => {
  const y = at(`.github/workflows/${f}.yml`), j = jobs(y); assert.deepEqual(Object.keys(j), Object.keys(parts).filter((k) => k !== 'top'));
  for (const [k, lines] of Object.entries(parts)) holds(k === 'top' ? top(y) : j[k], `${f}.yml, ${k}`, lines);
  for (const [k, x] of Object.entries(j)) { holds(x, `${f}.yml, ${k}`, [/^    runs-on: ubuntu-latest$/m, /^    timeout-minutes: \d+/m, /^    permissions: /m]); if (/\bgh (?:api|run|auth)|alert\.mjs|scripts\/(?:keep-clock|start-if-due)/.test(x)) assert.match(x, /GH_TOKEN: /, `${f}.yml, ${k} lost its token`); }
});
// What a line names has to exist: an output, a step, a variable. GitHub reads a wrong name as empty and says nothing.
const scripts = (job) => [...job.matchAll(/^( +)(?:- )?run: \|\n((?:\1 .*\n|\n)+)/gm)].map((m) => m[2]), HAS = /^(?:GITHUB_|RUNNER_|HOME$|PATH$)/;
for (const f of Object.keys(NEEDS)) test(`${f}.yml names only what is there, and its commands can be read`, () => {
  const y = at(`.github/workflows/${f}.yml`), j = jobs(y + '\n');
  for (const [k, x] of Object.entries(j)) {
    const where = `${f}.yml, ${k}: `, needs = /^    needs: \[?([^\]\n]+)/m.exec(x)?.[1].split(/, */) ?? []; assert.match(x, /^    steps:$/m, where + 'steps');
    for (const [, n, o] of x.matchAll(/needs\.([a-z-]+)(?:\.outputs\.(\w+))?/g)) { assert.ok(needs.includes(n), `${where}needs ${n}`); if (o) assert.match(j[n], new RegExp(`^    outputs: \\{.*\\b${o}: `, 'm'), `${where}${n} gives no ${o}`); }
    for (const [, id, o] of x.matchAll(/steps\.(\w+)\.outputs\.(\w+)/g)) { assert.match(x, new RegExp(`\\bid: ${id}\\b`), `${where}no step ${id}`); if (o !== 'page_url') assert.match(x, new RegExp(`\\b${o}=|"\\$PART=passed`), `${where}nothing writes ${o}`); }
    for (const sh of scripts(x)) {
      execFileSync('bash', ['-n'], { input: sh.replace(/\$\{\{.*?\}\}/g, 'x') }); assert.ok(sh.trim());
      for (const [, v] of sh.matchAll(/\$\{?([A-Z][A-Z_]+)\b/g)) assert.ok(HAS.test(v) || new RegExp(`\\b${v}(?:: |=)`).test(top(y) + x), `${where}no variable ${v}`);
      for (const v of new Set([...sh.matchAll(/"\$\{?([a-z]+)\b/g)].map((m) => m[1]))) assert.match(sh, new RegExp(`(?:\\b${v}=|\\bfor ${v} in|read -r .*\\b${v}\\b)`), `${where}nothing sets ${v}`);
    }
  }
});
test('the page for the old address can still be put up after years: no version of an add-on action, and only the three rights it needs', () => {
  const y = at('moved/moved.yml'); assert.deepEqual([...y.matchAll(/uses: *(\S+)/g)].map((x) => x[1]), ['actions/upload-pages-artifact@main', 'actions/deploy-pages@main']);
  holds(y, 'moved.yml', ['contents: read, pages: write, id-token: write', 'name: github-pages', 'node scripts/moved.mjs "$ADDRESS" "$RUNNER_TEMP/out" --live', "path: '${{ runner.temp }}/out'"]); assert.doesNotMatch(y, /schedule:|push:/);
});
