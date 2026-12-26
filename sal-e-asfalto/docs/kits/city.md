# City kit, for district artists

The `city` system turns `world.layout.lots` into streamed geometry, colliders, props and lights. Every district already has a default look; you only replace what you want. Register at import time from `src/content/<name>/index.ts`.

## Styles

```ts
districtStyles.add({ id: 'centro-art', district: 'centro', buildLot(lot, rng, sink) { ... }, dress(chunk, rng, sink) { ... } });
```

- `buildLot` replaces the default for every plot of the district (all uses). To keep the default for some, call `defaultStyle(lot.district).buildLot(lot, rng, sink)` (from `systems/city/styles`). The last style registered wins.
- `dress` is called per 130 m chunk touching the district. Once a district has one, the default bins, benches, planters and bollards go; lamps, traffic lights and phone booths stay. Keep props off footpaths and lanes (`footwayClearance` in `systems/city/footway`).
- `lot.rect` is already pulled back where a footpath clips the plot. Stay inside it at ground level.
- Work in the lot frame: `onLot(sink, lot, (s, width, depth) => ...)` from `styles/kit`. +Z faces the street, y = 0 is the ground.

## Rules

- Only `rng` for randomness. Lod 0 and lod 1 get the same seed: decide the silhouette before any lod-dependent `rng` call.
- `s.lod === 1` is the far silhouette: skip anything under about 1.5 m.
- Colliders are opt-in (`{ collide: true }` or `collideBox`) and only kept at lod 0.
- Windows are drawn by the shader: a wall is one quad with a `win_*` material. Do not model panes.
- Per plot, aim under 800 triangles for a house and 2000 for a big building. Thin uprights: `bar()` (one quad), not a box.

## Patterns (`Mat.pattern`)

- Surfaces: `plain plaster concrete brick block azulejo stone corrugated metal wood rooftile planks fabric glass tiles gravel rust container foliage emissive`. `accent` is the second colour (grout, ink, stripes, rust, dark leaves).
- Façades: `win_colonial` (arches, shutters), `win_flat`, `win_balcony`, `win_office`, `win_strip`, `win_curtain`, `win_shop` (one storey, door and fascia), `win_house` (door on the ground row), `win_factory`. `color` wall, `accent` shutters/frames/railing/fascia, `cell` window bay in metres, `glow` share lit at night.
- `wear` 0..1: salt, runs and splashes. `scale`: pattern size.

## Landmarks

`landmarks.add({ id, pos, radius, height, build(sink, rng) })`, in world coordinates. Named places have a simple stand-in on their reserved plot (`lot.reserved`); a landmark with that id, or positioned inside the plot, replaces it. Over 40 m high it stays visible at any distance.

## Signs, lamps, props

- `sink.sign(pos, heading, { text, sub?, width, height, bg, fg, style: 'painted'|'poster'|'neon'|'plate' })`: invented names only. `shopSign`, `posters`, `advert` in `styles/names` have ready lists.
- `sink.lamp(pos, color, radius, intensity?)`: ground pool, plus a real light near the camera.
- `sink.prop(id, pos, heading)`: `street_lamp bench bin cone bollard traffic_light phone_booth fence crate barrel planter`. Add your own with `props.add({ id, build, collider, mass?, onBreak?, thin?, drawDistance? })`; `build` draws it at the origin facing +Z.

## Helpers (`styles/kit`)

`walls faces all deck flatRoof cornice awning balcony bar door waterTank antenna clothesline bush tree palm gardenWall`.

## Preview

`?sandbox=w5` shows every district on a flat grid; `&places=1` adds the named places, `&focus=x,z` streams around a point, `&real=1` loads the real map.
