# Orchestrator notes (read after a context loss or a limit reset)

## Done
- Wave 0 foundation, Android wrapper (`tools/apk.sh`, SDK in /home/user/.android-sdk, run with ANDROID_SDK set), protagonists Lúcia + Jason.
- W2 vehicle physics: 4 cars, good stand-in models (screenshot liked), parks 8 cars at casa_jo.
  For car model work: wheel y = spec.y + compression*travel - restSag(spec). 'vehicle:impact' normal points INTO the vehicle. Headlights only glow.

- W4 input, camera, player, interact: done (12 tests; partner follows and rides; switch T / D-pad left / touch 'Trocar').
  Gaps: prompts and banners need the ui system; weapon switching, radio, map, pause belong to other systems; partner has no pathfinding.

- W3 characters: done (18 tests). Notes: NPC brains write intent before ORDER.CHARACTERS; seat y = hip height; car windows are opaque (hides occupants); single-body ragdoll (plug-in point setRagdollDriver); shot.mjs --view moves the camera after lateUpdate.

- W1 world: done (41 km roads, 2229 lots, POIs, colliders; pier deck at (150,622) y 3.6 waits for the Ferris wheel).
- APK 0.11 sent to the user (world + cars + characters + controls). Switching Lúcia/Jason verified in the build.

## Releasing
- Build from a clean worktree of HEAD (put it outside the project, symlink node_modules), then:
  `SAL_KEYSTORE=/home/user/Horizon/sal-e-asfalto/android/sal.keystore ANDROID_SDK=/home/user/.android-sdk bash tools/apk.sh`
  Keep that keystore: a new one forces the user to uninstall first.

- W6 sky + renderer: done (tiers, governor; no bloom/AO).

## In progress
- W10 police/heat/combat, W11 missions/story/save/title. Commit each when verified, then send the next APK.
- APK 0.20 sent (W9 traffic + pedestrians and W8 audio + radio included; npc service key is `npcs`).
- Done and released in APK 0.16: city buildings (W5; docs/kits/city.md), sky, HUD/menus/map (W7; docs/requests/W7.md).

## Known gaps
- A mouse click in a touch test hides the touch buttons (use page.touchscreen.tap).
- Triangle budget at low is nearly all city + world (about 180k); measure on a real phone before adding more.
- Named places (POIs) still use stand-in buildings; one Torres plot is open; some Orla blocks have no lots.
- Spawn faces the fence of the house rather than the street.

## Next (small batches, commit after each)
humanoid and car models, bikes/boats/heli,
fx, water, district content, QA.
