# Orchestrator notes (read after a context loss or a limit reset)

## Done
- Wave 0 foundation, Android wrapper (`tools/apk.sh`, SDK in /home/user/.android-sdk, run with ANDROID_SDK set), protagonists Lúcia + Jason.
- W2 vehicle physics: 4 cars, good stand-in models (screenshot liked), parks 8 cars at casa_jo.
  For car model work: wheel y = spec.y + compression*travel - restSag(spec). 'vehicle:impact' normal points INTO the vehicle. Headlights only glow.

## In progress
- W1 world, W3 characters, W4 input+camera+player (Lúcia/Jason switch via action 'special').

## Next (small batches, 4 at most, commit after each)
city buildings (src/systems/city), sky+lights+post, humanoid bodies, UI+HUD+menus, audio, fx, water, progress/save, missions engine,
then traffic/peds/police/combat/bikes/boats, districts, missions, radio, QA. APK to the user as soon as W1+W3+W4 land and play is verified.
