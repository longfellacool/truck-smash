#!/bin/bash
# save_preview.sh <branch> <token>: puts /tmp/shots on its own branch.
mkdir -p /tmp/shots && cd /tmp/shots
echo "$GITHUB_SHA" > commit.txt
git init -q -b "$1" && git add -A
git -c user.name=preview -c user.email=preview@users.noreply.github.com commit -qm "Preview of $GITHUB_SHA"
git push -qf "https://x-access-token:$2@github.com/$GITHUB_REPOSITORY.git" "$1"
