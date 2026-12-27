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
- Nothing running. APK 0.24 sent: waves 1 and 2 (world, city, sky, cars, characters, controls, HUD, audio, radio, traffic,
  pedestrians, combat, police, 5 story missions, money, save, title). Waiting for the user's feedback from a real phone.

## Known gaps
- A mouse click in a touch test hides the touch buttons (use page.touchscreen.tap).
- Never playtested by a human: driving difficulty in missions, the 120 s timer, race balance, how it sounds, phone speed.
- No fx system (muzzle flashes, explosion visuals), no shooting from vehicles, police cars struggle off road.
- The player starts with no weapon (combat.give). Save slots 1-3 and export codes have no UI. 'radio.score' has no caller.
- Module cycle warning in tests: sky -> player -> city ('uses').
- Triangle budget at low is nearly all city + world (about 180k); measure on a real phone before adding more.
- Named places (POIs) still use stand-in buildings; one Torres plot is open; some Orla blocks have no lots.
- Spawn faces the fence of the house rather than the street.

## Next (small batches, commit after each)
humanoid and car models, bikes/boats/heli,
fx, water, district content, QA.
