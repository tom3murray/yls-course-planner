#!/usr/bin/env bash
# Keeps one run of the clock waiting, so that the next look does not depend on GitHub's schedules.  scripts/keep-clock.sh
# The waiting is done by the environment "timer" (Settings, Environments): its wait timer holds a job back without using a machine.
# It never fails, like start-if-due.sh. Without a clear answer it starts a run: of two that wait, the first to wake finds the other and ends.
clock="repos/$GITHUB_REPOSITORY/actions/workflows/clock.yml"; pause="${RETRY_PAUSE:-15}"
ask() { for _ in 1 2 3 4; do if out="$("$@")"; then echo "$out"; return 0; fi; sleep "$pause"; done; return 1; }
waiting="$(ask gh api "$clock/runs?status=waiting&per_page=1" --jq .total_count)"
if [[ "$waiting" =~ ^[1-9][0-9]*$ ]]; then echo "Runs waiting already: $waiting"; exit 0; fi
if ask gh api -X POST "$clock/dispatches" -f ref="$GITHUB_REF_NAME"; then echo "The next look is set."; else echo "::warning::The next look could not be set."; fi
exit 0
