---
name: rbx
description: 'Front door for making Roblox games with every Roblox skill in this repo (the 18 SyphoDev skills, the Folk skills and the gamedev-skills pack). Reads the request, finds the best skill or set of skills for it (whole game, idea, market research, code, UI, map, 3D model, texture, animation, VFX, SFX, cutscene, launch, analytics, memory) and does the work with them in the right order. Use when the user types /rbx, or asks for something in a Roblox game without naming a skill, or when a Roblox request needs several skills together.'
argument-hint: '[o que você quer criar]'
---

# rbx: find the right Roblox skill and build

Request: $ARGUMENTS

If the request is empty, use what the user already asked for in the conversation. If there is nothing there either, ask
in one short question what they want to make, giving a whole game, a map, a menu and a game idea as examples.

## 1. Pick

Choose the narrowest row that covers the request. Take a whole-game row only when they want a whole game.

### SyphoDev pack

| The user wants | Skill |
|---|---|
| A whole game made, started or continued, from genre to publish | `create-roblox-game` |
| A full build with its asset stages run by agents in parallel | `roblox-build-orchestrator` |
| Ideas for what to make, what is trending | `roblox-game-ideas` |
| An honest score for an idea they already have | `game-feasibility` |
| Competitors, "has this been done", is a genre saturated | `roblox-market-research` |
| Luau code, systems, saves, remotes, economy, exploits, lag, a Rojo project | `roblox-code` |
| Menu, HUD, shop or icons in any style that is not a Folk look | `roblox-ui` |
| Greybox, arena, obby or terrain that must be proven playable (jumps, falls, sightlines) | `roblox-map` |
| Prop, weapon, creature, vehicle or plant as a mesh, not stud / voxel | `roblox-3d-model` |
| Texture, skin or material on an existing mesh or part | `roblox-texture-gen` |
| R15 animation, emote, smear frames, an animation that comes apart, R15 to R6 | `roblox-animation` |
| Particles, slash, aura, explosion, ultimate | `roblox-vfx` |
| Sound effects, ambience, music | `roblox-sfx` |
| Cutscene, intro, boss reveal, storyboard | `roblox-cutscene` |
| Launch prep: funnels, pacing, tutorial, shop rules, feedback box | `roblox-liveops` |
| How a live game is doing: retention, payers, what to fix | `roblox-game-health` |
| Remember decisions between sessions | `obsidian-brain` |
| Install tools, write `LOCAL.md`, "what do I need" | `roblox-skills-setup` |

### Folk pack

| The user wants | Skill |
|---|---|
| UI: white studded sheet, thick outlines, left rail, "steal a" look | `folk-stud-ui` |
| UI: dark navy body, coloured studded header, right rail, 3D windows | `folk-toybox-ui` |
| UI: Pet Simulator look, glossy candy gradients, egg or gem shop | `folk-pet-sim-ui` |
| R6 movement: weapon attacks, combos, walk, run, parkour, hit reactions | `folk-combat-animation` |
| Treadmills, speed trainers | `folk-treadmills` |
| Pet, mob, boss, vehicle or object in stud / voxel / LEGO style | `lihfolk-stud-voxel` |
| A decorated, good-looking map, lobby, hub or world made in Blender | `roblox-map-builder` |

### gamedev-skills pack

Focused guides on one topic each. They need no `link.sh`.

| The user wants | Skill |
|---|---|
| Remotes, server authority, rate limits, anti-exploit, hit validation | `roblox-networking` |
| Saves: DataStore, session locks, data loss, limits, leaderboards | `roblox-datastores` |
| UI that clips on phones, resets on respawn or loses gamepad focus | `roblox-ui-responsive` |
| Where things go in Studio, editing an existing place, Studio MCP, how to playtest | `roblox-studio-workflow` |
| Simulator economy: costs, multipliers, rebirths, pets, odds, balance | `roblox-simulator-economy` |
| Luau basics, a script that does not run or errors, typing, modules, selene or luau-lsp errors | `roblox-luau` |
| Raycasts, constraints, collision groups, network ownership, jitter, tunnelling, unreliable Touched | `roblox-physics` |
| Character lifecycle, respawn bugs, Humanoid, Tools, animations that do not play or replicate | `roblox-characters` |

### When two fit

- **Code**: a whole system or project is `roblox-code`; a question or bug only about remotes, saves, simulator numbers, Luau, physics or characters is
  the matching gamedev-skills guide. Load both when building one of those systems.

- **UI**: a described Folk look wins; otherwise `roblox-ui`. `roblox-ui-responsive` fixes layout and input, it is not a look. Never mix UI looks in one game unless asked.
- **Map**: layout and playability is `roblox-map`; visual world and props is `roblox-map-builder`. For both, prove the
  layout first, then dress it.
- **Animation**: R6 combat and movement is `folk-combat-animation`; R15, or a pose spec, is `roblox-animation`.
- **Models**: stud, voxel, blocky is `lihfolk-stud-voxel`; anything else is `roblox-3d-model`.
- **Several things at once, but not a whole game**: use each skill that applies, one at a time: idea, code, map, models and
  textures, animation, UI, VFX and SFX, cutscene, launch. Keep one palette and theme.
- **Whole game**: `create-roblox-game` drives. When it reaches an asset stage, use a Folk skill there if the look the user
  wants matches one.
- **Physics**: ragdoll, fling, traps and custom gravity fit the `roblox-fisica` plugin if it is installed; otherwise
  `roblox-physics`.
- **Nothing here fits**: use another available skill that does, or do the work normally. Do not force a skill.

If the choice still depends on something only the user knows, ask one short question. Otherwise pick and go.

## 2. Build

1. Tell the user in one line which skill or skills you picked and why.
2. For a SyphoDev skill, first run `bash .claude/skills/rbx/scripts/link.sh` from the repo root, once per session. Those
   skills call their scripts through `~/.claude/skills/<name>/`, and this links them there.
3. Load the skill with the Skill tool and follow it. If it cannot be loaded that way, read
   `.claude/skills/<name>/SKILL.md`. Do not work from the tables above alone.
4. `LOCAL.md not found` is normal on a fresh machine: it is personal and not committed. Use the defaults in the skill's
   `LOCAL.template.md` and carry on; suggest `roblox-skills-setup` only when a missing setting really blocks the work.
5. Check a tool before a job that needs it: Blender for models, animation and Blender maps; Rojo, Lune, Selene and StyLua
   for the code gates; a connected Roblox Studio MCP for anything done in Studio. If one is missing, say so before starting
   and do the parts that work without it.
6. The SyphoDev skills name the official Studio MCP (`mcp__Roblox_Studio__*`). If a different Studio MCP is connected,
   use its equivalent tools. Check which place is open, and whether it is read-only or shared, before writing to it.
7. Never ask for an API key in chat or write one to a file. Publishing, uploading or spending Robux needs the user's yes.
8. Do not use Kaggle: its terms ban this use.
9. Build games and outputs outside `.claude/`. In a cloud session, commit what the user wants to keep.

Reply in the user's language.
