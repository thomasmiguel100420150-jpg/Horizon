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
- W5 city buildings, W7 HUD/minimap/menus, W8 audio + radio, W9 traffic + pedestrians (systems/population, systems/npc).
  Next APK to the user when buildings + HUD (+ whatever else is ready) are in.

## Next (small batches, 4 at most, commit after each)
city buildings (src/systems/city), sky+lights+post, humanoid bodies, UI+HUD+menus, audio, fx, water, progress/save, missions engine,
then traffic/peds/police/combat/bikes/boats, districts, missions, radio, QA. APK to the user as soon as W1+W3+W4 land and play is verified.
