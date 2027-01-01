#!/usr/bin/env bash
# Starts "Update and publish" when its last run is older than <minutes>.  scripts/start-if-due.sh <minutes>
# It never fails: a red timed run sends an email each time. If updates really stop, the self-check says so, once.
site="repos/$GITHUB_REPOSITORY/actions/workflows/site.yml"
at="$(gh api "$site/runs?per_page=20" --jq '[.workflow_runs[] | select(.conclusion != "cancelled")][0].created_at // empty')"
last=0; [ -z "$at" ] || last="$(date -d "$at" +%s || echo 0)"
age=$(( ($(date +%s) - last) / 60 )); echo "Last run $age minutes ago; the next is due after $1."
[ "$age" -lt "$1" ] || gh api -X POST "$site/dispatches" -f ref="$GITHUB_REF_NAME" || echo "::warning::The update could not be started."
exit 0
