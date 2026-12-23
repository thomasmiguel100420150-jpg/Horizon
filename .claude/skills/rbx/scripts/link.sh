#!/usr/bin/env bash
# The SyphoDev skills call their scripts as ~/.claude/skills/<name>/... but live in this repo.
# Link each one there. Safe to re-run; never replaces something that already exists.
set -euo pipefail
skills="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
dst="$HOME/.claude/skills"
mkdir -p "$dst"
for name in create-roblox-game game-feasibility obsidian-brain roblox-3d-model roblox-animation \
  roblox-build-orchestrator roblox-code roblox-cutscene roblox-game-health roblox-game-ideas roblox-liveops \
  roblox-map roblox-market-research roblox-sfx roblox-skills-setup roblox-texture-gen roblox-ui roblox-vfx; do
  if [ "$dst/$name" -ef "$skills/$name" ]; then continue; fi
  if [ -e "$dst/$name" ] || [ -L "$dst/$name" ]; then
    echo "kept existing $dst/$name (not the copy in this repo)"
  else
    ln -s "$skills/$name" "$dst/$name"
  fi
done
echo "skills ready in $dst"
