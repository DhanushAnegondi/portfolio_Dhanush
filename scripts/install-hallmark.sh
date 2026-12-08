#!/usr/bin/env bash
# Install the Hallmark design skill (MIT, nutlope/hallmark) into this project at a pinned commit,
# plus its edit-time Floor lint hook in .claude/settings.json. Run from the repo root.
set -euo pipefail
COMMIT=04977e1
tmp="$(mktemp -d)"
git clone --quiet https://github.com/nutlope/hallmark.git "$tmp/hallmark"
git -C "$tmp/hallmark" checkout --quiet "$COMMIT"
src="$tmp/hallmark/skills/hallmark"
rm -rf .claude/skills/hallmark && mkdir -p .claude/skills/hallmark
for p in SKILL.md LICENSE references scripts agents; do cp -r "$src/$p" .claude/skills/hallmark/; done
rm -rf .claude/skills/hallmark/scripts/fixtures
echo "$COMMIT" > .claude/skills/hallmark/.source-commit
node .claude/skills/hallmark/scripts/install-hook.mjs
rm -rf "$tmp"
echo "hallmark @ $COMMIT installed"
