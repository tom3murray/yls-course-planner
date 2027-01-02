#!/usr/bin/env bash
# Starts "Update and publish" when its last run is older than <minutes>.  scripts/start-if-due.sh <minutes>
# It never fails: a red timed run sends an email each time. If updates really stop, the self-check says so, once.
repo="repos/$GITHUB_REPOSITORY" site="repos/$GITHUB_REPOSITORY/actions/workflows/site.yml" wait="$1"
# While Yale refuses the reader, ask only about three times a day. The open issue remembers that.
if gh api "$repo/issues?labels=catalog-update&state=open" --jq '.[0].body // ""' | grep -q '<!-- cause:blocked -->' && [ "$wait" -lt 480 ]; then wait=480; echo "Yale refuses the reader, so the pace is slow."; fi
if runs="$(gh api "$site/runs?branch=$GITHUB_REF_NAME&per_page=20" --jq '.workflow_runs[] | [.id, .status, (.conclusion // "none"), (.run_started_at // .created_at)] | @tsv')"; then
  at="$(awk -F'\t' '$3 != "cancelled" { print $4; exit }' <<< "$runs")"
  last=0; [ -z "$at" ] || last="$(date -d "$at" +%s || echo 0)"
  age=$(( ($(date +%s) - last) / 60 )); echo "Last run $age minutes ago; the next is due after $wait."
  # All time limits of a run together are 100 minutes. One that is older and not done hangs, or waits for an approval, and would keep every later one waiting. GitHub also says yes to a
  # plain "cancel" that the run then ignores, so the forced one always follows.
  awk -F'\t' '$1 != "" && $2 != "completed" { print $1, $4 }' <<< "$runs" | while read -r id began; do
    [ $(( $(date +%s) - $(date -d "$began" +%s) )) -lt 7200 ] || { echo "Run $id hangs."; for how in cancel force-cancel; do gh api -X POST "$repo/actions/runs/$id/$how" --silent || true; done; }
  done
  [ "$age" -ge "$wait" ] || exit 0
else # GitHub does not say when the last run was: then only in every third hour, rather than at each tick or never
  echo "::warning::GitHub did not say when the last run was."; [ $(( 10#$(date -u +%H) % 3 )) = 0 ] || exit 0
fi
gh api -X POST "$site/dispatches" -f ref="$GITHUB_REF_NAME" || echo "::warning::The update could not be started."
exit 0
