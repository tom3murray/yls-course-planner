#!/usr/bin/env bash
# Keeps one run of the clock waiting, so that the next look does not depend on GitHub's schedules.  scripts/keep-clock.sh [number of the run that asks]
# The waiting is done by the environment "timer" (Settings, Environments): its wait timer holds a job back without using a machine.
# A run that was started by another one and is not done either waits or is about to; one from before yesterday hangs and does not count.
# A run of the clock that asks for itself gives way only to newer ones, so of two that wake together exactly one goes on.
# It never fails, like start-if-due.sh. Without a clear answer it starts a run.
clock="repos/$GITHUB_REPOSITORY/actions/workflows/clock.yml"; pause="${RETRY_PAUSE:-15}"
ask() { for _ in 1 2 3 4; do if out="$("$@")"; then echo "$out"; return 0; fi; sleep "$pause"; done; return 1; }
others="$(ask gh api "$clock/runs?event=workflow_dispatch&branch=$GITHUB_REF_NAME&per_page=30" --jq "[.workflow_runs[] | select(.status != \"completed\" and .id > ${1:-0} and (.created_at | fromdateiso8601) > now - 86400)] | length")"
if [[ "$others" =~ ^[1-9][0-9]*$ ]]; then echo "Runs waiting already: $others"; exit 0; fi
if ask gh api -X POST "$clock/dispatches" -f ref="$GITHUB_REF_NAME"; then echo "The next look is set."; else echo "::warning::The next look could not be set."; fi
exit 0
