---
name: folk
description: 'Entry point for the Folk Roblox skills in this repo. Reads the request, picks the right skill or skills (folk-stud-ui, folk-toybox-ui, folk-treadmills, lihfolk-stud-voxel, roblox-map-builder) and does the work with them. Use when the user types /folk or says "folk" without naming one of those skills, or when a Roblox request needs several of them together, such as a map plus pets plus a shop.'
argument-hint: '[o que você quer criar]'
---

# Folk: pick the right skill and build

Request: $ARGUMENTS

If the request is empty, use what the user already asked for in the conversation. If there is nothing there either, ask
in one short question what they want to make, giving menu, pet/boss, treadmill and map as examples.

## 1. Pick

| The user wants | Skill |
|---|---|
| Menu, window or HUD: white studded sheet, no title bar, thick outlines, left rail, "steal a" look; rebirth window; FOLK Icon Pack icons | `folk-stud-ui` |
| Menu, window or HUD: dark navy body, coloured studded header, glossy buttons, right-side rail, 3D windows that follow the cursor; daily or free rewards | `folk-toybox-ui` |
| Treadmill, speed trainer, treadmill rarities, animation or VFX | `folk-treadmills` |
| Pet, animal, mob, boss, vehicle or object in stud / voxel / LEGO style | `lihfolk-stud-voxel` |
| Map, lobby, hub, zone, obby, arena, or placing props in a world | `roblox-map-builder` |

- **The two UI skills overlap** (shop, quests, backpack, index, settings). Follow the look the user described, or the
  one their game already uses. If neither is known, ask which look they want, describing each in a few words.
  Never mix the two in one game unless asked.
- **Several things at once**: use every skill that applies, one at a time. World first, then models, then menus.
  Keep one palette and theme across them.
- **Nothing fits** (game scripts, saving, physics, another engine): say so in one line and do the work normally, with
  another available skill if one matches. Do not force a Folk skill.

## 2. Build

1. Tell the user in one line which skill you picked and why.
2. Load it with the Skill tool and follow its instructions. If it cannot be loaded that way, read
   `.claude/skills/<name>/SKILL.md`. Do not work from the table above alone.
3. Before a treadmill, voxel or map job, check that Blender is available (`${BLENDER:-blender} --version`). If it is
   not, say so before starting.
4. `roblox-map-builder` may hold only its `SKILL.md`. If its `scripts/` folder is missing, say that its exporter and
   validator are unavailable and use it as a method guide. Do not swap in the same-named scripts from
   `folk-treadmills`.

Reply in the user's language.
