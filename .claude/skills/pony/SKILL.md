---
name: pony
description: 'Entry point for the ponytail skills in this repo. Reads the request, picks the right one (ponytail, ponytail-review, ponytail-audit, ponytail-debt, ponytail-gain, ponytail-help) and runs it. Use when the user types /pony or says "pony" without naming one of those skills.'
argument-hint: '[o que você quer fazer]'
---

# Pony: pick the right ponytail skill and run it

Request: $ARGUMENTS

If the request is empty, use what the user already asked for in the conversation. If there is nothing there either,
ask in one short question what they want, giving "criar ou consertar algo", "revisar uma mudança" and "auditar o
projeto" as examples.

## Pick

| The user wants | Skill |
|---|---|
| Write, fix, refactor or simplify code, choose a dependency; or set the level (`lite`, `full`, `ultra`, `off`) | `ponytail` |
| Review a change: uncommitted work, the last commit, a branch, a PR, or named files | `ponytail-review` |
| Audit a whole repo or folder: bugs, risks, bloat, what can be deleted | `ponytail-audit` |
| List the shortcuts left in the code (`shortcut:` comments) | `ponytail-debt` |
| See how much ponytail saves (published benchmark) | `ponytail-gain` |
| Learn the levels and commands | `ponytail-help` |
| Take a task all the way to a reviewed GitHub PR | `ponytail-task-to-pr`: do not start it. It pushes and posts on GitHub, so it only runs when the user types it. Give them the ready line: `/ponytail-task-to-pr <task>` |

- **Review or audit?** A change is a review, existing code as a whole is an audit. Both only report. Fix findings
  only if the user asked for fixes, using `ponytail`.
- **Several steps** ("audit and fix"): run the skills one at a time, in the order asked.
- **Roblox menus, models, maps or animation**: load `ponytail` for how to work and `folk` for what to build. The Folk
  skill decides the look; ponytail never cuts visual detail the user asked for.

## Run

1. Tell the user in one line which skill you picked and why.
2. Load it with the Skill tool, passing the request (or the level) as arguments, and follow it. If it cannot be loaded that way, read
   `.claude/skills/<name>/SKILL.md`. Do not work from the table above alone.

Reply in the user's language.
