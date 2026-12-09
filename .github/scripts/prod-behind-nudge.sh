#!/usr/bin/env bash
# Compares the commit production runs with the head of the base branch. When prod is behind, or runs
# a commit that isn't on the branch, it renders the PR comment for the prod-behind nudge.
#
# Merging deploys prod, and a deploy ships every commit between the live one and the branch head.
# After a rollback (a redeploy of an older commit or image) the rolled-back commits are
# still on the branch, so the next merge ships them again unless they were reverted.
#
# Inputs (env):
#   LIVE_URL        URL returning JSON with the live commit as `commit`, or as the 12-char prefix
#                   of `buildId` ("<sha12>-<suffix>")
#   LIVE_OVERRIDE   optional: use this commit as the live one instead of fetching LIVE_URL (tests)
#   BASE_REF        git ref of the base branch head, e.g. origin/main (needs full history)
#   SHIPS_WITH      what deploys the base branch, finishing "... deploys all of these"
#                   (default: "Merging this PR")
#   GRACE_MINUTES   a base head younger than this may still be deploying, so stay quiet (default 30)
#   NOW_OVERRIDE    optional epoch seconds to use as "now" (tests)
#   BODY_FILE       where to write the comment body (default: ./prod-behind-nudge-comment.md)
#   GITHUB_OUTPUT   if set, `state` (and `body_file` when a body was written) are appended to it
#
# state: current (prod runs the base head: delete any comment), behind or offbranch (post or update
# the comment), or skip (live commit unknown, or a deploy may be in flight: leave any comment alone).
# Always exits 0; it never blocks anything.
set -uo pipefail

BASE_REF="${BASE_REF:-origin/main}"
GRACE_MINUTES="${GRACE_MINUTES:-30}"
BODY_FILE="${BODY_FILE:-./prod-behind-nudge-comment.md}"
MARKER="<!-- prod-behind-nudge -->"
SHIPS_WITH="${SHIPS_WITH:-Merging this PR}"
base_name=${BASE_REF#origin/}

finish() {
  echo "state=$1${2:+ $2}"
  # The run summary shows why there is no comment: a skip leaves any earlier comment as it was.
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then echo "Prod behind nudge: \`state=$1\`${2:+ $2}" >> "$GITHUB_STEP_SUMMARY"; fi
  if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
    echo "state=$1" >> "$GITHUB_OUTPUT"
    if [[ $1 == behind || $1 == offbranch ]]; then echo "body_file=$BODY_FILE" >> "$GITHUB_OUTPUT"; fi
  fi
  exit 0
}
footer="<sub>This comment updates in place and goes away once prod runs the head of \`$base_name\`. It's a nudge, not a check.</sub>"

live="${LIVE_OVERRIDE:-}"
if [[ -z $live ]]; then
  url=${LIVE_URL:?LIVE_URL or LIVE_OVERRIDE is required}
  # A fresh query string gets past an edge cache (vet's build-id.json is cached for 5 minutes).
  [[ $url == *\?* ]] && url+="&t=$(date +%s)" || url+="?t=$(date +%s)"
  live=$(curl -sS --fail -m 15 "$url" \
    | jq -r '.commit // (.buildId // "" | split("-")[0])' 2>/dev/null)
fi
if [[ ! $live =~ ^[0-9a-f]{7,40}$ ]]; then
  echo "::warning::prod-behind nudge skipped: no commit from ${LIVE_URL:-LIVE_OVERRIDE}"
  finish skip "(no commit from ${LIVE_URL:-LIVE_OVERRIDE})"
fi
base_full=$(git rev-parse -q --verify "$BASE_REF^{commit}") || finish skip "(no $BASE_REF)"
# A live commit this clone doesn't have was deployed from something we never fetched: off-branch.
live_full=$(git rev-parse -q --verify "$live^{commit}" 2>/dev/null) || live_full=$live

if [[ $live_full == "$base_full" ]]; then
  rm -f "$BODY_FILE"
  finish current "live=${live_full:0:12}"
fi

if git merge-base --is-ancestor "$live_full" "$base_full" 2>/dev/null; then
  age_min=$(( (${NOW_OVERRIDE:-$(date +%s)} - $(git log -1 --format=%ct "$base_full")) / 60 ))
  if (( age_min < GRACE_MINUTES )); then
    finish skip "($base_name head is ${age_min}m old; a deploy may be in flight)"
  fi
  count=$(git rev-list --count "$live_full..$base_full")
  {
    cat <<BODY
$MARKER
> [!WARNING]
> **Prod is $count commit(s) behind \`$base_name\`**

Production runs \`${live_full:0:12}\`, and \`$base_name\` has moved on since. $SHIPS_WITH deploys all of these, oldest first:

BODY
    # Each line goes in a code span, so a subject's "(#1198)" or "@scope/pkg" doesn't backlink the
    # PR or ping anyone on every nudge. Backticks are dropped so a subject can't close the span.
    # Oldest first: after a rollback the commits next to the live one are the bad ones.
    git log --reverse --format='%h %s' "$live_full..$base_full" | head -n 30 | tr -d '`' | sed 's/.*/- `&`/'
    if (( count > 30 )); then echo "- …and $((count - 30)) newer"; fi
    cat <<BODY

If prod was **rolled back on purpose**, revert the bad commit on \`$base_name\` first, or it ships again. If a deploy failed, is still running or was never run, check that first.

$footer
BODY
  } > "$BODY_FILE"
  finish behind "live=${live_full:0:12} count=$count"
fi

cat > "$BODY_FILE" <<BODY
$MARKER
> [!WARNING]
> **Prod runs a commit that isn't on \`$base_name\`**

Production runs \`${live_full:0:12}\`, which isn't in \`$base_name\`'s history (a deploy from another branch, or by hand). $SHIPS_WITH deploys \`$base_name\` and drops whatever that commit carried. Land that change on \`$base_name\` first, or confirm dropping it is intended.

$footer
BODY
finish offbranch "live=${live_full:0:12}"
