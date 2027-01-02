#!/usr/bin/env bash
# Keeps one run of the clock waiting, so that the next look does not depend on GitHub's schedules.  scripts/keep-clock.sh
# The waiting is done by the environment "timer" (Settings, Environments): its wait timer holds a job back without using a machine.
# It never fails, like start-if-due.sh.
clock="repos/$GITHUB_REPOSITORY/actions/workflows/clock.yml"
waiting="$(gh api "$clock/runs?status=waiting&per_page=1" --jq .total_count)"
if [ "$waiting" = 0 ]; then gh api -X POST "$clock/dispatches" -f ref="$GITHUB_REF_NAME" && echo "The next look is set."; else echo "Runs waiting already: $waiting"; fi
exit 0
